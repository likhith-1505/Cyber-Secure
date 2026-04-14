import logging
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Device, Event, EventTelemetry, SystemSetting
from app.schemas import EventCreate
from app.services.device_health import update_device_heartbeat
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
        record_auth_failure(identifier, reason="unknown_device", auto_block_enabled=auto_block_enabled)
        if device_id:
            record_auth_failure(
                device_id.strip(),
                reason="unknown_device",
                auto_block_enabled=auto_block_enabled,
            )
        logger.warning(f"Authentication failed: Unknown device '{identifier}'")
        raise HTTPException(
            status_code=401,
            detail=f"Device not registered: {identifier}",
        )

    quarantined, retry_after = is_quarantined(lookup_device.device_id)
    if quarantined and auto_block_enabled:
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
        record_auth_failure(
            lookup_device.device_id,
            reason="inactive_device",
            auto_block_enabled=auto_block_enabled,
        )
        logger.warning(f"Authentication failed: Device '{lookup_device.device_id}' not active")
        raise HTTPException(
            status_code=403,
            detail=f"Device not active: {lookup_device.device_id}",
        )

    # Check if device is trusted (requires API key validation)
    if lookup_device.is_trusted and lookup_device.api_key:
        if not api_key or api_key != lookup_device.api_key:
            record_auth_failure(
                lookup_device.device_id,
                reason="invalid_api_key",
                auto_block_enabled=auto_block_enabled,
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
    }

    event = Event(
        event_id=f"LOG-{uuid4().hex[:8].upper()}",
        event_type=canonical_event_type,
        source=source_name,
        source_type=source_type,
        timestamp=event_time,
        severity=payload.severity,
        action_taken=action_taken,
        location=payload.room_location,
        pipeline_status="Pending",
    )

    db.add(event)
    generated_alerts = generate_alerts_for_event(db, event, telemetry=telemetry_payload)
    db.commit()
    db.refresh(event)

    telemetry_record = EventTelemetry(
        event_id=event.event_id,
        device_id=payload.device_id or resolved_device_id,
        device_name=payload.device_name or source_name,
        source_type=payload.source_type or source_type,
        sensor_type=payload.sensor_type,
        battery_level=payload.battery_level,
        signal_strength=payload.signal_strength,
        network_status=payload.network_status,
        image_url=payload.image_url,
        capture_reference=payload.capture_reference,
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
            "sensor_type": payload.sensor_type,
            "battery_level": payload.battery_level,
            "signal_strength": payload.signal_strength,
            "network_status": payload.network_status,
            "image_url": payload.image_url,
            "capture_reference": payload.capture_reference,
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
