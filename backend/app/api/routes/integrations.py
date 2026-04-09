from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, Event
from app.services import check_elasticsearch_health, get_pipeline_info

router = APIRouter()


def _to_utc(value):
    if value is None:
        return None
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        value = parsed
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _relative_time(value) -> str:
    timestamp = _to_utc(value)
    if timestamp is None:
        return "No data"
    now = datetime.now(timezone.utc)
    seconds = max(0, int((now - timestamp).total_seconds()))
    if seconds < 60:
        return "Just now"
    if seconds < 3600:
        return f"{seconds // 60} min ago"
    if seconds < 86400:
        return f"{seconds // 3600} hr ago"
    return timestamp.strftime("%Y-%m-%d %H:%M")


def _display_kibana_status(value: str) -> str:
    normalized = (value or "").strip().lower()
    if normalized == "connected":
        return "Connected"
    if normalized == "reachable":
        return "Reachable"
    if normalized == "configured_unverified":
        return "Configured (Unverified)"
    if normalized == "error":
        return "Error"
    return "Disconnected"


@router.get("/integrations")
def get_integrations(db: Session = Depends(get_db)):
    pipeline = get_pipeline_info()
    elastic = check_elasticsearch_health()
    kibana_status = str(elastic.get("kibana_status", "disconnected"))

    devices = db.query(Device).all()
    events = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).all()
    alerts = db.query(Alert).order_by(Alert.created_at.desc(), Alert.id.desc()).all()

    total_devices = len(devices)
    online_devices = sum(1 for device in devices if (device.status or "").strip().lower() == "online")
    latest_event_time = events[0].timestamp if events else None
    latest_alert_time = alerts[0].timestamp if alerts else None
    latest_engine_time = latest_event_time
    if latest_alert_time and (latest_engine_time is None or _to_utc(latest_alert_time) > _to_utc(latest_engine_time)):
        latest_engine_time = latest_alert_time

    if total_devices == 0:
        gateway_status = "No Data"
        gateway_health = "Unknown"
    elif online_devices == 0:
        gateway_status = "Disconnected"
        gateway_health = "Warning"
    else:
        gateway_status = "Connected"
        gateway_health = "Stable" if online_devices == total_devices else "Warning"

    if len(events) == 0 and len(alerts) == 0:
        alert_engine_status = "No Data"
        alert_engine_health = "Unknown"
    else:
        alert_engine_status = "Operational"
        alert_engine_health = "Stable"

    integrations = [
        {
            "name": "Elasticsearch",
            "purpose": "Indexes security telemetry for search and analytics.",
            "status": "Connected" if bool(elastic.get("reachable", False)) else "Disconnected",
            "last_sync": _relative_time(elastic.get("last_indexed_event_timestamp")),
            "health": "Healthy" if bool(elastic.get("reachable", False)) else "Warning",
            "details": f"Index: {pipeline.get('elasticsearch_index') or 'Not configured'}",
            "icon": "Database",
        },
        {
            "name": "Kibana",
            "purpose": "Provides visualization and exploratory analytics for indexed events.",
            "status": _display_kibana_status(kibana_status),
            "last_sync": _relative_time(elastic.get("last_indexed_event_timestamp")),
            "health": "Healthy"
            if kibana_status == "connected"
            else "Warning"
            if kibana_status in {"reachable", "configured_unverified", "disconnected"}
            else "Error",
            "details": str(pipeline.get("kibana_url") or "KIBANA_URL not configured"),
            "icon": "Radar",
        },
        {
            "name": "Device Gateway",
            "purpose": "Collects endpoint telemetry from registered smart-home devices.",
            "status": gateway_status,
            "last_sync": _relative_time(latest_event_time),
            "health": gateway_health,
            "details": f"{online_devices} / {total_devices} devices currently online",
            "icon": "Cable",
        },
        {
            "name": "Alert Engine",
            "purpose": "Generates and tracks actionable incidents from incoming events.",
            "status": alert_engine_status,
            "last_sync": _relative_time(latest_engine_time),
            "health": alert_engine_health,
            "details": f"{len(events)} events processed • {len(alerts)} alerts recorded",
            "icon": "BellRing",
        },
    ]

    return {
        "status": "success",
        "total": len(integrations),
        "data": integrations,
        "elastic": {
            "elasticsearch_index": pipeline.get("elasticsearch_index"),
            "kibana_url": pipeline.get("kibana_url"),
            "connected": bool(elastic.get("reachable", False)),
            "kibana_status": kibana_status,
            "kibana_reachable": bool(elastic.get("kibana_reachable", False)),
        },
    }


@router.get("/integrations/elastic")
def get_elastic_integration_info() -> dict[str, object]:
    pipeline = get_pipeline_info()
    elastic = check_elasticsearch_health()

    return {
        "status": "success",
        "data": {
            "elasticsearch_url": pipeline.get("elasticsearch_url"),
            "elasticsearch_index": pipeline.get("elasticsearch_index"),
            "kibana_url": pipeline.get("kibana_url"),
            "elasticsearch_connected": bool(elastic.get("reachable", False)),
            "index_exists": bool(elastic.get("index_exists", False)),
            "cluster_status": elastic.get("cluster_status", "unknown"),
            "kibana_status": elastic.get("kibana_status", "disconnected"),
            "kibana_reachable": bool(elastic.get("kibana_reachable", False)),
        },
    }
