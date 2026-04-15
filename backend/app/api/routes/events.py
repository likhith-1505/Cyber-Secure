import logging
import json
from pathlib import Path
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import AuthFailureAttempt, Device, Event, EventTelemetry, SystemSetting
from app.schemas import EventCreate
from app.services.device_health import update_device_heartbeat
from app.services.camera_intelligence import infer_image
from app.services import (
    EVENTS_LIMIT,
    enforce_rate_limit,
    generate_alerts_for_event,
    index_event_to_elasticsearch,
    is_quarantined,
    normalize_event_type,
    record_auth_failure,
    record_auth_success,
)

router = APIRouter()
logger = logging.getLogger(__name__)

_LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost"}
_SIMULATED_EVENT_DEVICE_PROFILES: dict[str, dict[str, str]] = {
    "motion_detected": {
        "device_id": "ESP32-PIR-001",
        "default_severity": "Medium",
        "default_action": "Motion event queued for operator review",
        "default_location": "Garage",
    },
    "unknown_device_attempt": {
        "device_id": "GATEWAY-001",
        "default_severity": "High",
        "default_action": "Unauthorized device handshake blocked",
        "default_location": "Network Segment A",
    },
    "lock_access_denied": {
        "device_id": "FRONT-DOOR-LOCK-001",
        "default_severity": "Medium",
        "default_action": "Lock denial pattern flagged for review",
        "default_location": "Front Door",
    },
    "camera_human_detected": {
        "device_id": "CAM-LIVING-001",
        "default_severity": "High",
        "default_action": "Human detection snapshot escalated",
        "default_location": "Front Door",
    },
}


class SimulatedEventCreate(BaseModel):
    event_type: str = Field(..., min_length=2, max_length=64)
    source_device: str | None = Field(default=None, min_length=2, max_length=120)
    source_type: str | None = Field(default=None, min_length=2, max_length=64)
    sensor_type: str | None = Field(default=None, min_length=2, max_length=64)
    timestamp: datetime | None = None
    severity: str | None = Field(default=None, min_length=2, max_length=32)
    action_taken: str | None = Field(default=None, min_length=2, max_length=255)
    room_location: str | None = Field(default=None, min_length=2, max_length=120)
    battery_level: int | None = Field(default=None, ge=0, le=100)
    signal_strength: int | None = Field(default=None, ge=0, le=100)
    network_status: str | None = Field(default=None, min_length=2, max_length=32)
    image_url: str | None = Field(default=None, max_length=500)
    capture_reference: str | None = Field(default=None, max_length=255)


def infer_source_type(source_device: str) -> str:
    device = source_device.lower()

    if "camera" in device:
        return "Camera"
    if "lock" in device:
        return "Lock"
    if "gateway" in device:
        return "Gateway"
    if "sensor" in device:
        return "Sensor"
    return "Device"


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _resolve_event_source(payload: EventCreate, db: Session) -> tuple[str, str, str | None]:
    if payload.source_device:
        provided_source = payload.source_device.strip()
        if provided_source:
            explicit_source_type = payload.source_type.strip() if payload.source_type else None
            matched = db.query(Device).filter(Device.name == provided_source).first()
            if matched is not None:
                return matched.name, explicit_source_type or infer_source_type(matched.type), matched.device_id
            return provided_source, explicit_source_type or infer_source_type(provided_source), payload.device_id

    if payload.device_id:
        device = db.query(Device).filter(Device.device_id == payload.device_id).first()
        if device is not None:
            explicit_source_type = payload.source_type.strip() if payload.source_type else None
            return device.name, explicit_source_type or infer_source_type(device.type), device.device_id

    if payload.device_name:
        provided_name = payload.device_name.strip()
        if provided_name:
            explicit_source_type = payload.source_type.strip() if payload.source_type else None
            matched = db.query(Device).filter(Device.name == provided_name).first()
            if matched is not None:
                return matched.name, explicit_source_type or infer_source_type(matched.type), matched.device_id
            return provided_name, explicit_source_type or infer_source_type(provided_name), payload.device_id

    raise HTTPException(
        status_code=422,
        detail="Provide device_id, device_name, or source_device",
    )


def _ensure_loopback_request(request: Request) -> None:
    client_host = (request.client.host if request.client and request.client.host else "").strip().lower()
    if client_host in _LOOPBACK_HOSTS:
        return

    raise HTTPException(
        status_code=403,
        detail="Simulated events are only allowed from localhost",
    )


def _is_camera_related_event(event_type: str, source_type: str, source_name: str) -> bool:
    normalized_event = normalize_event_type(event_type)
    source_type_hint = (source_type or "").strip().lower()
    source_name_hint = (source_name or "").strip().lower()

    return (
        normalized_event.startswith("camera_")
        or "camera" in source_type_hint
        or "camera" in source_name_hint
    )


def _resolve_local_image_path(image_reference: str | None) -> str | None:
    raw = (image_reference or "").strip()
    if not raw:
        return None
    lowered = raw.lower()
    if lowered.startswith("http://") or lowered.startswith("https://"):
        return None
    if raw.startswith("/camera-intelligence-output/"):
        return None

    candidate = Path(raw).expanduser().resolve()
    if not candidate.exists() or not candidate.is_file():
        return None

    return str(candidate)


def _run_auto_camera_dl(
    *,
    event_type: str,
    source_type: str,
    source_name: str,
    image_reference: str | None,
) -> dict[str, object] | None:
    if not _is_camera_related_event(event_type, source_type, source_name):
        return None

    image_path = _resolve_local_image_path(image_reference)
    if image_path is None:
        return None

    try:
        inference = infer_image(image_path=image_path)
    except Exception as exc:
        logger.warning("Auto camera DL inference skipped due to processing error: %s", exc)
        return None

    mapped_event_type = None
    why_flagged = "No security-relevant objects detected by automatic camera intelligence"
    if inference.event_payload is not None:
        mapped_event_type = str(inference.event_payload.get("event_type") or "") or None
        why_flagged = str(inference.event_payload.get("action_taken") or why_flagged)

    return {
        "source_image_path": image_path,
        "annotated_image_path": inference.annotated_image_path,
        "detection_details": inference.detections,
        "detection_count": int(inference.detection_count or 0),
        "highest_confidence": inference.highest_confidence,
        "mapped_event_type": mapped_event_type,
        "why_flagged": why_flagged,
    }


def _record_network_auth_failure(
    *,
    db: Session,
    payload: EventCreate,
    identifier: str,
    reason: str,
    auto_block_enabled: bool,
    preferred_device_id: str | None,
    preferred_source_name: str | None,
) -> dict[str, object]:
    failure_meta = record_auth_failure(
        identifier,
        reason=reason,
        auto_block_enabled=auto_block_enabled,
    )

    failure_count = int(failure_meta.get("failure_count") or 0)
    quarantined = bool(failure_meta.get("quarantined", False))

    source_name = (
        preferred_source_name
        or payload.source_device
        or payload.device_name
        or payload.device_id
        or identifier
    )
    source_type = payload.source_type or infer_source_type(source_name)

    event_type = "unknown_device_attempt"
    if quarantined:
        event_type = "device_quarantined"
    elif failure_count >= 2:
        event_type = "repeated_auth_failure"

    event_time = datetime.now(timezone.utc)
    action_taken = (
        f"Auth failure reason={reason}; attempts_in_window={failure_count}; "
        f"quarantined={'yes' if quarantined else 'no'}"
    )
    severity = "Critical" if quarantined else "High" if failure_count >= 2 else "Medium"

    event = Event(
        event_id=f"LOG-{uuid4().hex[:8].upper()}",
        event_type=event_type,
        source=source_name,
        source_type=source_type,
        timestamp=event_time,
        severity=severity,
        action_taken=action_taken,
        location=payload.room_location or "Network Segment A",
        pipeline_status="Pending",
    )
    db.add(event)
    db.flush()

    telemetry_payload: dict[str, object] = {
        "device_id": preferred_device_id or payload.device_id,
        "device_name": payload.device_name or source_name,
        "source_type": source_type,
        "sensor_type": payload.sensor_type or "Network",
        "network_status": payload.network_status or "unstable",
        "capture_reference": f"auth_failure:{reason}",
    }
    generate_alerts_for_event(db, event, telemetry=telemetry_payload)

    telemetry_record = EventTelemetry(
        event_id=event.event_id,
        device_id=preferred_device_id or payload.device_id,
        device_name=payload.device_name or source_name,
        source_type=source_type,
        sensor_type=payload.sensor_type or "Network",
        battery_level=payload.battery_level,
        signal_strength=payload.signal_strength,
        network_status=payload.network_status,
        image_url=payload.image_url,
        capture_reference=f"auth_failure:{reason}",
    )
    db.add(telemetry_record)

    attempt_log = AuthFailureAttempt(
        source_identifier=identifier,
        device_id=preferred_device_id or payload.device_id,
        source_device=source_name,
        reason=reason,
        failure_count=failure_count,
        quarantined=quarantined,
    )
    db.add(attempt_log)

    db.commit()
    db.refresh(event)

    indexing_result = index_event_to_elasticsearch(event, telemetry=telemetry_payload)
    indexed_ok = bool(indexing_result.get("indexed", False))
    event.pipeline_status = "Indexed" if indexed_ok else "Failed"
    db.commit()

    logger.warning(
        "Network auth security event recorded identifier=%s reason=%s failure_count=%s event_type=%s quarantined=%s",
        identifier,
        reason,
        failure_count,
        event_type,
        quarantined,
    )

    return {
        "failure_count": failure_count,
        "quarantined": quarantined,
        "event_type": event_type,
    }


def _authenticate_device(payload: EventCreate, db: Session) -> Device | None:
    """
    Authenticate device by checking trusted device registry.
    Returns Device if valid; raises HTTPException if unauthorized.
    """
    device_id = payload.device_id
    device_name = payload.device_name
    source_device = payload.source_device
    api_key = payload.api_key
    source_identifier = (source_device or device_id or device_name or "unknown").strip()

    auto_block_setting = db.query(SystemSetting).filter(SystemSetting.key == "device_auto_block").first()
    auto_block_enabled = True
    if auto_block_setting is not None:
        auto_block_enabled = str(auto_block_setting.value).strip().lower() in {"1", "true", "yes", "on"}

    quarantined, retry_after = is_quarantined(source_identifier)
    if not quarantined and device_id:
        quarantined, retry_after = is_quarantined(device_id.strip())
    if quarantined and auto_block_enabled:
        _record_network_auth_failure(
            db=db,
            payload=payload,
            identifier=source_identifier,
            reason="quarantined_source",
            auto_block_enabled=auto_block_enabled,
            preferred_device_id=device_id.strip() if device_id else None,
            preferred_source_name=source_identifier,
        )
        logger.warning(
            "Authentication blocked: source '%s' is temporarily quarantined (%ss remaining)",
            source_identifier,
            retry_after,
        )
        raise HTTPException(
            status_code=403,
            detail=f"Source temporarily quarantined due to repeated authentication failures. Retry in {retry_after}s",
        )

    # Resolve which device identifier to use
    lookup_device = None
    if source_device:
        lookup_device = db.query(Device).filter(Device.name == source_device.strip()).first()
    elif device_id:
        lookup_device = db.query(Device).filter(Device.device_id == device_id.strip()).first()
    elif device_name:
        lookup_device = db.query(Device).filter(Device.name == device_name.strip()).first()

    # Device not found in registry
    if lookup_device is None:
        identifier = source_identifier
        _record_network_auth_failure(
            db=db,
            payload=payload,
            identifier=identifier,
            reason="unknown_device",
            auto_block_enabled=auto_block_enabled,
            preferred_device_id=device_id.strip() if device_id else None,
            preferred_source_name=source_identifier,
        )
        logger.warning(f"Authentication failed: Unknown device '{identifier}'")
        raise HTTPException(
            status_code=401,
            detail=f"Device not registered: {identifier}",
        )

    quarantined, retry_after = is_quarantined(lookup_device.device_id)
    if quarantined and auto_block_enabled:
        _record_network_auth_failure(
            db=db,
            payload=payload,
            identifier=lookup_device.device_id,
            reason="quarantined_device",
            auto_block_enabled=auto_block_enabled,
            preferred_device_id=lookup_device.device_id,
            preferred_source_name=lookup_device.name,
        )
        logger.warning(
            "Authentication blocked: device '%s' is temporarily quarantined (%ss remaining)",
            lookup_device.device_id,
            retry_after,
        )
        raise HTTPException(
            status_code=403,
            detail=f"Source temporarily quarantined due to repeated authentication failures. Retry in {retry_after}s",
        )

    # Device not active
    if not lookup_device.is_active:
        _record_network_auth_failure(
            db=db,
            payload=payload,
            identifier=lookup_device.device_id,
            reason="inactive_device",
            auto_block_enabled=auto_block_enabled,
            preferred_device_id=lookup_device.device_id,
            preferred_source_name=lookup_device.name,
        )
        logger.warning(f"Authentication failed: Device '{lookup_device.device_id}' not active")
        raise HTTPException(
            status_code=403,
            detail=f"Device not active: {lookup_device.device_id}",
        )

    # Check if device is trusted (requires API key validation)
    if lookup_device.is_trusted and lookup_device.api_key:
        if not api_key or api_key != lookup_device.api_key:
            _record_network_auth_failure(
                db=db,
                payload=payload,
                identifier=lookup_device.device_id,
                reason="invalid_api_key",
                auto_block_enabled=auto_block_enabled,
                preferred_device_id=lookup_device.device_id,
                preferred_source_name=lookup_device.name,
            )
            logger.warning(f"Authentication failed: Invalid API key for device '{lookup_device.device_id}'")
            raise HTTPException(
                status_code=401,
                detail="Invalid or missing API key",
            )
    elif lookup_device.is_trusted and not lookup_device.api_key:
        # Device is marked trusted but has no key set yet - allow for now
        logger.warning(f"Warning: Device '{lookup_device.device_id}' is trusted but has no API key")

    record_auth_success(lookup_device.device_id)
    return lookup_device


@router.post("/events")
def create_event(
    payload: EventCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    enforce_rate_limit(
        request=request,
        endpoint_name="events",
        limit=EVENTS_LIMIT[0],
        window_seconds=EVENTS_LIMIT[1],
    )

    # Authenticate device before processing event
    authenticated_device = _authenticate_device(payload, db)

    event_time = payload.timestamp or datetime.now(timezone.utc)
    if event_time.tzinfo is None:
        event_time = event_time.replace(tzinfo=timezone.utc)

    update_device_heartbeat(
        authenticated_device,
        seen_at=event_time,
        battery_level=payload.battery_level,
        signal_strength=payload.signal_strength,
    )

    source_name, source_type, resolved_device_id = _resolve_event_source(payload, db)
    canonical_event_type = normalize_event_type(payload.event_type)
    action_taken = payload.action_taken or "Telemetry event ingested"
    event_severity = payload.severity

    auto_camera_dl = _run_auto_camera_dl(
        event_type=canonical_event_type,
        source_type=payload.source_type or source_type,
        source_name=payload.source_device or payload.device_name or source_name,
        image_reference=payload.image_url or payload.capture_reference,
    )
    if auto_camera_dl is not None:
        mapped = str(auto_camera_dl.get("mapped_event_type") or "").strip()
        if mapped == "camera_human_detected" and canonical_event_type != "camera_human_detected":
            canonical_event_type = "camera_human_detected"
        elif mapped and canonical_event_type.startswith("camera_"):
            canonical_event_type = normalize_event_type(mapped)

        if mapped == "camera_human_detected" and event_severity in {"Low", "Medium"}:
            event_severity = "High"

        action_taken = str(auto_camera_dl.get("why_flagged") or action_taken)

    telemetry_payload: dict[str, object] = {
        "device_id": payload.device_id or resolved_device_id,
        "device_name": payload.device_name or source_name,
        "source_type": payload.source_type or source_type,
        "sensor_type": payload.sensor_type,
        "battery_level": payload.battery_level,
        "signal_strength": payload.signal_strength,
        "network_status": payload.network_status,
        "image_url": payload.image_url,
        "capture_reference": payload.capture_reference,
        "annotated_image_path": payload.annotated_image_path,
        "detection_details": payload.detection_details,
        "highest_confidence": payload.highest_confidence,
    }
    if auto_camera_dl is not None:
        telemetry_payload["image_url"] = str(auto_camera_dl.get("source_image_path") or telemetry_payload.get("image_url") or "") or None
        telemetry_payload["capture_reference"] = str(auto_camera_dl.get("annotated_image_path") or telemetry_payload.get("capture_reference") or "") or None
        telemetry_payload["annotated_image_path"] = auto_camera_dl.get("annotated_image_path")
        telemetry_payload["detection_details"] = auto_camera_dl.get("detection_details")
        telemetry_payload["highest_confidence"] = auto_camera_dl.get("highest_confidence")

    event = Event(
        event_id=f"LOG-{uuid4().hex[:8].upper()}",
        event_type=canonical_event_type,
        source=source_name,
        source_type=source_type,
        timestamp=event_time,
        severity=event_severity,
        action_taken=action_taken,
        location=payload.room_location,
        pipeline_status="Pending",
    )

    db.add(event)
    generated_alerts = generate_alerts_for_event(db, event, telemetry=telemetry_payload)
    db.commit()
    db.refresh(event)

    telemetry_detection_details = telemetry_payload.get("detection_details")
    detection_details_json = None
    if telemetry_detection_details:
        try:
            detection_details_json = json.dumps(telemetry_detection_details)
        except (TypeError, ValueError):
            detection_details_json = None

    telemetry_record = EventTelemetry(
        event_id=event.event_id,
        device_id=str(telemetry_payload.get("device_id") or "") or None,
        device_name=str(telemetry_payload.get("device_name") or "") or None,
        source_type=str(telemetry_payload.get("source_type") or "") or None,
        sensor_type=str(telemetry_payload.get("sensor_type") or "") or None,
        battery_level=telemetry_payload.get("battery_level"),
        signal_strength=telemetry_payload.get("signal_strength"),
        network_status=str(telemetry_payload.get("network_status") or "") or None,
        image_url=str(telemetry_payload.get("image_url") or "") or None,
        capture_reference=str(telemetry_payload.get("capture_reference") or "") or None,
        annotated_image_path=str(telemetry_payload.get("annotated_image_path") or "") or None,
        detection_details=detection_details_json,
        highest_confidence=telemetry_payload.get("highest_confidence"),
    )
    db.add(telemetry_record)
    db.commit()

    indexing_result = index_event_to_elasticsearch(event, telemetry=telemetry_payload)
    indexed_ok = bool(indexing_result.get("indexed", False))
    event.pipeline_status = "Indexed" if indexed_ok else "Failed"
    db.commit()
    db.refresh(event)

    if not bool(indexing_result.get("indexed", False)):
        logger.warning(
            "Event %s persisted to SQLite but Elasticsearch indexing was not successful: %s",
            event.event_id,
            indexing_result.get("message", "unknown reason"),
        )

    timestamp_iso = _to_utc(event.timestamp)

    return {
        "status": "success",
        "generated_alerts": len(generated_alerts),
        "auto_camera_dl": auto_camera_dl,
        "pipeline": {
            "sqlite_persisted": True,
            "elasticsearch_indexed": indexed_ok,
            "elasticsearch_status": indexing_result.get("status", "unknown"),
            "elasticsearch_message": indexing_result.get("message", ""),
            "elasticsearch_index": indexing_result.get("index"),
            "stored_pipeline_status": event.pipeline_status,
        },
        "data": {
            "id": event.event_id,
            "event_type": event.event_type,
            "source": event.source,
            "source_device_id": resolved_device_id,
            "source_type": event.source_type,
            "timestamp": timestamp_iso.isoformat(timespec="seconds") if timestamp_iso else None,
            "severity": event.severity,
            "action_taken": event.action_taken,
            "location": event.location,
            "pipeline_status": event.pipeline_status,
            "sensor_type": telemetry_payload.get("sensor_type"),
            "battery_level": telemetry_payload.get("battery_level"),
            "signal_strength": telemetry_payload.get("signal_strength"),
            "network_status": telemetry_payload.get("network_status"),
            "image_url": telemetry_payload.get("image_url"),
            "capture_reference": telemetry_payload.get("capture_reference"),
            "annotated_image_path": telemetry_payload.get("annotated_image_path"),
            "detection_details": telemetry_payload.get("detection_details"),
            "highest_confidence": telemetry_payload.get("highest_confidence"),
        },
    }


@router.post("/events/simulate")
def simulate_event(
    payload: SimulatedEventCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    _ensure_loopback_request(request)

    canonical_event_type = normalize_event_type(payload.event_type)
    profile = _SIMULATED_EVENT_DEVICE_PROFILES.get(canonical_event_type)
    if profile is None:
        raise HTTPException(
            status_code=422,
            detail=(
                "Unsupported simulated event type. Supported values: "
                "motion_detected, unknown_device_attempt, lock_access_denied, camera_human_detected"
            ),
        )

    trusted_device = db.query(Device).filter(Device.device_id == profile["device_id"]).first()
    if trusted_device is None:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Trusted device profile missing for {canonical_event_type}. "
                "Run seed_trusted_devices.py and retry."
            ),
        )

    if not trusted_device.is_active:
        raise HTTPException(
            status_code=403,
            detail=f"Trusted device is inactive: {trusted_device.device_id}",
        )

    if not trusted_device.is_trusted or not trusted_device.api_key:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Trusted device credentials are not configured for {trusted_device.device_id}. "
                "Run seed_trusted_devices.py and retry."
            ),
        )

    event_payload = EventCreate(
        event_type=canonical_event_type,
        source_device=(payload.source_device or trusted_device.name),
        device_id=trusted_device.device_id,
        device_name=trusted_device.name,
        source_type=payload.source_type,
        sensor_type=payload.sensor_type,
        timestamp=payload.timestamp,
        severity=(payload.severity or profile["default_severity"]),
        action_taken=(payload.action_taken or profile["default_action"]),
        room_location=(payload.room_location or profile["default_location"]),
        battery_level=payload.battery_level,
        signal_strength=payload.signal_strength,
        network_status=payload.network_status,
        image_url=payload.image_url,
        capture_reference=payload.capture_reference,
        api_key=trusted_device.api_key,
    )

    return create_event(event_payload, request, db)
