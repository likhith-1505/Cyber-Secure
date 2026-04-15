from datetime import datetime, timezone
from secrets import token_urlsafe
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, Event
from app.services.device_health import (
    compute_health_status,
    parse_last_seen,
    reconcile_device_health,
    status_label,
)
from app.services import check_elasticsearch_health, get_pipeline_info

router = APIRouter()


class DeviceRegisterRequest(BaseModel):
    device_name: str = Field(..., min_length=2, max_length=120)
    device_type: str = Field(..., min_length=2, max_length=64)
    sensor_type: str = Field(..., min_length=2, max_length=64)
    room_location: str = Field(..., min_length=2, max_length=120)


def _generate_device_id() -> str:
    return f"PLUG-{uuid4().hex[:10].upper()}"


def _generate_api_key() -> str:
    # 43-char URL-safe key is compatible with existing API key constraints.
    return token_urlsafe(32)


@router.post("/device/register")
def register_device(payload: DeviceRegisterRequest, db: Session = Depends(get_db)) -> dict[str, object]:
    normalized_name = payload.device_name.strip()

    existing_name = db.query(Device).filter(Device.name == normalized_name).first()
    if existing_name is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Device name already registered: {normalized_name}",
        )

    device_id = _generate_device_id()
    while db.query(Device).filter(Device.device_id == device_id).first() is not None:
        device_id = _generate_device_id()

    api_key = _generate_api_key()
    while db.query(Device).filter(Device.api_key == api_key).first() is not None:
        api_key = _generate_api_key()

    # Start as offline until first heartbeat event is received through /api/events.
    device = Device(
        device_id=device_id,
        name=normalized_name,
        type=payload.device_type.strip(),
        location=payload.room_location.strip(),
        status="Offline",
        last_seen="1970-01-01T00:00:00+00:00",
        security_state="Secure",
        telemetry_state="Pending",
        battery=None,
        signal=100,
        health=95,
        api_key=api_key,
        is_trusted=True,
        is_active=True,
    )

    db.add(device)
    db.commit()

    return {
        "status": "success",
        "message": "Device registered successfully",
        "data": {
            "device_id": device_id,
            "api_key": api_key,
            "device_name": normalized_name,
            "device_type": payload.device_type.strip(),
            "sensor_type": payload.sensor_type.strip(),
            "room_location": payload.room_location.strip(),
            "trusted": True,
        },
    }


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _canonical_device_key(value: str | None) -> str:
    return (value or "").strip().casefold()


def _format_last_seen(value: datetime | None) -> str:
    timestamp = _to_utc(value)
    if timestamp is None:
        return "Unknown"

    now = datetime.now(timezone.utc)
    delta_seconds = max(0, int((now - timestamp).total_seconds()))
    if delta_seconds < 60:
        return "Just now"
    if delta_seconds < 3600:
        return f"{delta_seconds // 60} min ago"
    if delta_seconds < 86400:
        return f"{delta_seconds // 3600} hr ago"
    return timestamp.strftime("%Y-%m-%d %H:%M")


def _normalize_severity(value: str | None) -> str:
    normalized = (value or "").strip().lower()
    if normalized == "critical":
        return "Critical"
    if normalized == "high":
        return "High"
    if normalized in {"medium", "warning"}:
        return "Medium"
    return "Low"


def _infer_sensor_type(device_type: str | None, source_type: str | None) -> str | None:
    candidate = (source_type or device_type or "").strip()
    if not candidate:
        return None
    lowered = candidate.lower()
    if "sensor" in lowered:
        return candidate
    if lowered in {"camera", "gateway", "collector", "lock"}:
        return None
    return candidate


def _determine_device_status(last_seen: datetime | None, fallback_status: str | None) -> tuple[str, str]:
    status = compute_health_status(last_seen)
    if last_seen is None and fallback_status:
        fallback = (fallback_status or "").strip().lower()
        if fallback in {"online", "unstable", "offline"}:
            status = fallback

    return status_label(status), status


def _determine_security_status(
    active_alerts: list[Alert],
    total_alerts: int,
    latest_severity: str,
) -> str:
    if any((alert.status or "").strip().lower() == "investigating" for alert in active_alerts):
        return "Investigating"

    if any(
        _normalize_severity(alert.severity) in {"Critical", "High"}
        for alert in active_alerts
    ):
        return "Intrusion"

    if total_alerts > 0:
        return "Warning"

    if latest_severity in {"Critical", "High", "Medium"}:
        return "Warning"

    if latest_severity == "Low":
        return "Secure"

    return "Unknown"


def _make_inferred_device_id(name: str) -> str:
    slug = "".join(ch if ch.isalnum() else "-" for ch in name.strip().lower()).strip("-")
    return f"INF-{slug[:32].upper() or 'UNKNOWN'}"


@router.get("/devices")
def get_devices(db: Session = Depends(get_db)) -> dict[str, object]:
    reconcile_device_health(db)

    devices = db.query(Device).order_by(Device.id.asc()).all()
    events = db.query(Event).order_by(Event.timestamp.desc(), Event.id.desc()).all()
    alerts = db.query(Alert).order_by(Alert.timestamp.desc(), Alert.id.desc()).all()

    inventory: dict[str, dict[str, object]] = {}
    lookup_to_key: dict[str, str] = {}

    for device in devices:
        key = _canonical_device_key(device.name)
        if not key:
            continue
        inventory[key] = {
            "device_id": device.device_id,
            "device_name": device.name,
            "device_type": device.type,
            "source_type": None,
            "sensor_type": _infer_sensor_type(device.type, None),
            "room_location": device.location,
            "fallback_status": device.status,
            "last_seen_at": parse_last_seen(device.last_seen),
            "battery": device.battery,
            "signal": device.signal,
            "health": device.health,
            "is_trusted": bool(device.is_trusted),
            "is_active": bool(device.is_active),
            "created_at": _to_utc(device.created_at),
            "events": [],
            "alerts": [],
        }
        lookup_to_key[key] = key
        device_id_key = _canonical_device_key(device.device_id)
        if device_id_key:
            lookup_to_key[device_id_key] = key

    for event in events:
        source_name = (event.source or "").strip()
        if not source_name:
            continue

        source_key = _canonical_device_key(source_name)
        key = lookup_to_key.get(source_key, source_key)
        if key not in inventory:
            inventory[key] = {
                "device_id": _make_inferred_device_id(source_name),
                "device_name": source_name,
                "device_type": event.source_type or "Device",
                "source_type": event.source_type,
                "sensor_type": _infer_sensor_type(event.source_type, event.source_type),
                "room_location": event.location or "Unknown",
                "fallback_status": None,
                "battery": None,
                "signal": None,
                "health": None,
                "is_trusted": False,
                "is_active": True,
                "created_at": None,
                "events": [],
                "alerts": [],
            }
            lookup_to_key[source_key] = key

        entry = inventory[key]
        entry["events"].append(event)

        if not entry.get("source_type") and event.source_type:
            entry["source_type"] = event.source_type
        if not entry.get("room_location") and event.location:
            entry["room_location"] = event.location
        if entry.get("device_type") in {None, "", "Device"} and event.source_type:
            entry["device_type"] = event.source_type

    for alert in alerts:
        source_name = (alert.source_device or "").strip()
        if not source_name:
            continue

        source_key = _canonical_device_key(source_name)
        key = lookup_to_key.get(source_key, source_key)
        if key not in inventory:
            inventory[key] = {
                "device_id": _make_inferred_device_id(source_name),
                "device_name": source_name,
                "device_type": alert.source_type or "Device",
                "source_type": alert.source_type,
                "sensor_type": _infer_sensor_type(alert.source_type, alert.source_type),
                "room_location": alert.location or "Unknown",
                "fallback_status": None,
                "battery": None,
                "signal": None,
                "health": None,
                "is_trusted": False,
                "is_active": True,
                "created_at": None,
                "events": [],
                "alerts": [],
            }
            lookup_to_key[source_key] = key

        entry = inventory[key]
        entry["alerts"].append(alert)

        if not entry.get("source_type") and alert.source_type:
            entry["source_type"] = alert.source_type
        if not entry.get("room_location") and alert.location:
            entry["room_location"] = alert.location
        if entry.get("device_type") in {None, "", "Device"} and alert.source_type:
            entry["device_type"] = alert.source_type

    data: list[dict[str, object]] = []
    for entry in inventory.values():
        device_events: list[Event] = entry["events"]
        device_alerts: list[Alert] = entry["alerts"]
        active_alerts = [
            alert
            for alert in device_alerts
            if (alert.status or "").strip().lower() in {"open", "investigating"}
        ]

        latest_event = device_events[0] if device_events else None
        latest_alert = device_alerts[0] if device_alerts else None

        latest_event_time = _to_utc(latest_event.timestamp) if latest_event else None
        latest_alert_time = _to_utc(latest_alert.timestamp) if latest_alert else None

        last_seen_timestamp = entry.get("last_seen_at")
        if last_seen_timestamp is None:
            last_seen_timestamp = latest_event_time
            if latest_alert_time and (last_seen_timestamp is None or latest_alert_time > last_seen_timestamp):
                last_seen_timestamp = latest_alert_time

        latest_severity = "Unknown"
        if latest_event and latest_alert:
            if latest_alert_time and latest_event_time and latest_alert_time >= latest_event_time:
                latest_severity = _normalize_severity(latest_alert.severity)
            else:
                latest_severity = _normalize_severity(latest_event.severity)
        elif latest_event:
            latest_severity = _normalize_severity(latest_event.severity)
        elif latest_alert:
            latest_severity = _normalize_severity(latest_alert.severity)

        latest_pipeline_status = (
            (latest_event.pipeline_status or "").strip() if latest_event else ""
        )
        telemetry_status = latest_pipeline_status.title() if latest_pipeline_status else "No Data"

        status, health_status = _determine_device_status(last_seen_timestamp, entry.get("fallback_status"))
        security_status = _determine_security_status(
            active_alerts=active_alerts,
            total_alerts=len(device_alerts),
            latest_severity=latest_severity,
        )

        data.append(
            {
                "device_id": entry["device_id"],
                "device_name": entry["device_name"],
                "source_type": entry.get("source_type") or entry.get("device_type") or "Unknown",
                "device_type": entry.get("device_type") or "Unknown",
                "sensor_type": _infer_sensor_type(
                    str(entry.get("device_type") or ""),
                    str(entry.get("source_type") or ""),
                ),
                "room_location": entry.get("room_location") or "Unknown",
                "status": status,
                "health_status": health_status,
                "security_status": security_status,
                "last_seen": _format_last_seen(last_seen_timestamp),
                "last_seen_timestamp": last_seen_timestamp.isoformat() if last_seen_timestamp else None,
                "telemetry_status": telemetry_status,
                "indexing_status": telemetry_status,
                "total_events": len(device_events),
                "total_alerts": len(device_alerts),
                "latest_severity_seen": latest_severity,
                "battery": entry.get("battery"),
                "signal": entry.get("signal"),
                "health": entry.get("health"),
                "is_trusted": bool(entry.get("is_trusted", False)),
                "is_active": bool(entry.get("is_active", True)),
                "created_at": (
                    entry.get("created_at").isoformat(timespec="seconds")
                    if isinstance(entry.get("created_at"), datetime)
                    else None
                ),
            }
        )

    data.sort(
        key=lambda item: (
            item.get("last_seen_timestamp") is None,
            item.get("last_seen_timestamp") or "",
            item.get("device_name") or "",
        ),
        reverse=True,
    )

    pipeline = get_pipeline_info()
    elastic = check_elasticsearch_health()

    return {
        "status": "success",
        "total": len(data),
        "data": data,
        "meta": {
            "elasticsearch_connected": bool(elastic.get("reachable", False)),
            "kibana_configured": bool(pipeline.get("kibana_url")),
            "kibana_url": pipeline.get("kibana_url"),
            "index_name": pipeline.get("elasticsearch_index"),
            "last_indexed_event_timestamp": elastic.get("last_indexed_event_timestamp"),
        },
    }
