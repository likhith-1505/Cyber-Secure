from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, Event
from app.services import check_elasticsearch_health, get_pipeline_info

router = APIRouter()


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _normalize_severity(value: str | None) -> str:
    normalized = (value or "").strip().lower()
    if normalized == "critical":
        return "Critical"
    if normalized == "high":
        return "High"
    if normalized in {"medium", "warning"}:
        return "Medium"
    return "Low"


def _relative_time(value: datetime | None, now: datetime) -> str:
    timestamp = _to_utc(value)
    if timestamp is None:
        return "Unknown"

    seconds = max(0, int((now - timestamp).total_seconds()))
    if seconds < 60:
        return "Just now"
    if seconds < 3600:
        return f"{seconds // 60} min ago"
    if seconds < 86400:
        return f"{seconds // 3600} hr ago"
    return timestamp.strftime("%Y-%m-%d %H:%M")


def _kibana_panel_status(value: str) -> str:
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


@router.get("/monitoring")
def get_monitoring(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(hours=24)

    devices = db.query(Device).all()
    events = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).all()
    alerts = db.query(Alert).order_by(Alert.created_at.desc(), Alert.id.desc()).all()

    events_last_24h = [
        event for event in events if (event_time := _to_utc(event.timestamp)) is not None and event_time >= day_ago
    ]
    alerts_last_24h = [
        alert for alert in alerts if (alert_time := _to_utc(alert.timestamp)) is not None and alert_time >= day_ago
    ]

    total_devices = len(devices)
    online_devices = sum(1 for device in devices if (device.status or "").strip().lower() == "online")
    active_alerts = sum(
        1
        for alert in alerts
        if (alert.status or "").strip().lower() in {"open", "investigating"}
    )
    critical_incidents_24h = sum(
        1 for alert in alerts_last_24h if _normalize_severity(alert.severity) == "Critical"
    )

    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()
    kibana_status = str(elastic.get("kibana_status", "disconnected"))
    kibana_connected = kibana_status == "connected"
    kibana_reachable = kibana_status in {"connected", "reachable"}

    summary_cards = [
        {
            "title": "Devices Online",
            "value": f"{online_devices} / {total_devices}",
            "trend": "Current endpoint availability",
        },
        {
            "title": "Events (24h)",
            "value": str(len(events_last_24h)),
            "trend": "From telemetry event stream",
        },
        {
            "title": "Active Alerts",
            "value": str(active_alerts),
            "trend": "Open and investigating incidents",
        },
        {
            "title": "Critical Incidents (24h)",
            "value": str(critical_incidents_24h),
            "trend": "Critical severity incidents in last 24h",
        },
    ]

    connectivity_trend = []
    for offset in range(23, -1, -1):
        bucket_start = (now - timedelta(hours=offset)).replace(minute=0, second=0, microsecond=0)
        bucket_end = bucket_start + timedelta(hours=1)
        active_devices = {
            event.source
            for event in events
            if (event_time := _to_utc(event.timestamp)) is not None
            and bucket_start <= event_time < bucket_end
            and (event.source or "").strip()
        }
        connectivity_trend.append(
            {
                "time": bucket_start.strftime("%H:00"),
                "online": len(active_devices),
            }
        )

    ingestion_trend = []
    for offset in range(23, -1, -1):
        bucket_start = (now - timedelta(hours=offset)).replace(minute=0, second=0, microsecond=0)
        bucket_end = bucket_start + timedelta(hours=1)
        event_count = sum(
            1
            for event in events
            if (event_time := _to_utc(event.timestamp)) is not None
            and bucket_start <= event_time < bucket_end
        )
        ingestion_trend.append(
            {
                "time": bucket_start.strftime("%H:00"),
                "events": event_count,
            }
        )

    index_name = str(pipeline.get("elasticsearch_index") or "Not configured")
    health_panels = [
        {
            "title": "Device Connectivity Status",
            "icon": "Link2",
            "status": "Healthy" if total_devices > 0 and online_devices == total_devices else "Warning",
            "uptime": f"{(online_devices / total_devices * 100):.1f}%" if total_devices > 0 else "0.0%",
            "primary_metric": f"{online_devices} / {total_devices} devices online",
            "secondary_metric": f"{total_devices - online_devices} offline",
        },
        {
            "title": "Event Ingestion Health",
            "icon": "HeartPulse",
            "status": "Stable" if len(events_last_24h) > 0 else "Monitoring",
            "uptime": "Last 24h",
            "primary_metric": f"{len(events_last_24h)} events captured",
            "secondary_metric": f"{len(alerts_last_24h)} alerts generated",
        },
        {
            "title": "Elasticsearch Indexing Status",
            "icon": "Database",
            "status": "Healthy" if bool(elastic.get("reachable", False)) else "Warning",
            "uptime": str(elastic.get("cluster_status", "unknown")),
            "primary_metric": f"Index: {index_name}",
            "secondary_metric": "Connected" if bool(elastic.get("reachable", False)) else "Disconnected",
        },
        {
            "title": "Kibana Sync/Availability Status",
            "icon": "Server",
            "status": _kibana_panel_status(kibana_status),
            "uptime": "Reachable" if kibana_reachable else "Unavailable",
            "primary_metric": str(pipeline.get("kibana_url") or "KIBANA_URL not set"),
            "secondary_metric": "Connected to Kibana API" if kibana_connected else "Kibana API not confirmed",
        },
    ]

    operational_incidents: list[dict[str, str]] = []
    for alert in alerts[:8]:
        alert_time = _to_utc(alert.timestamp)
        operational_incidents.append(
            {
                "time": _relative_time(alert_time, now),
                "incident": alert.title or "Security alert",
                "impact": f"{_normalize_severity(alert.severity)} severity at {alert.location or 'Unknown location'}",
                "state": alert.status or "Open",
            }
        )

    for event in events[:8]:
        event_time = _to_utc(event.timestamp)
        severity = _normalize_severity(event.severity)
        if severity not in {"High", "Critical"}:
            continue
        operational_incidents.append(
            {
                "time": _relative_time(event_time, now),
                "incident": f"Event: {(event.event_type or 'unknown_event').replace('_', ' ').title()}",
                "impact": f"{severity} event from {event.source or 'Unknown device'}",
                "state": "Monitoring",
            }
        )

    operational_incidents = operational_incidents[:8]

    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()

    return {
        "status": "success",
        "data": {
            "summary_cards": summary_cards,
            "connectivity_trend": connectivity_trend,
            "ingestion_trend": ingestion_trend,
            "health_panels": health_panels,
            "operational_incidents": operational_incidents,
            "elastic_pipeline": {
                "backend_status": "Operational",
                "backend_reachable": True,
                "elasticsearch_configured": bool(pipeline.get("elasticsearch_url")),
                "elasticsearch_reachable": bool(elastic.get("reachable", False)),
                "elasticsearch_status": "Connected"
                if bool(elastic.get("reachable", False))
                else "Disconnected",
                "index_exists": bool(elastic.get("index_exists", False)),
                "indexing_active": bool(elastic.get("reachable", False))
                and bool(elastic.get("index_exists", False)),
                "kibana_configured": bool(pipeline.get("kibana_url")),
                "kibana_reachable": kibana_reachable,
                "kibana_status": kibana_status,
                "kibana_url": pipeline.get("kibana_url"),
                "elasticsearch_index": pipeline.get("elasticsearch_index"),
                "cluster_status": elastic.get("cluster_status", "unknown"),
                "last_indexed_event_timestamp": elastic.get("last_indexed_event_timestamp"),
                "error": elastic.get("error"),
                "kibana_error": elastic.get("kibana", {}).get("error") if isinstance(elastic.get("kibana"), dict) else None,
            },
        },
    }


@router.get("/monitoring/elastic-health")
def get_elastic_health() -> dict[str, object]:
    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()

    return {
        "status": "success",
        "data": {
            "backend_status": "Operational",
            "backend_reachable": True,
            "elasticsearch_connected": bool(elastic.get("reachable", False)),
            "elasticsearch": elastic,
            "index_name": pipeline.get("elasticsearch_index"),
            "last_indexed_event_timestamp": elastic.get("last_indexed_event_timestamp"),
            "pipeline": pipeline,
            "kibana_configured": bool(pipeline.get("kibana_url")),
            "kibana_reachable": bool(elastic.get("kibana_reachable", False)),
            "kibana_status": elastic.get("kibana_status", "disconnected"),
            "kibana_url": pipeline.get("kibana_url"),
        },
    }


@router.get("/monitoring/pipeline-status")
def get_pipeline_status() -> dict[str, object]:
    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()

    return {
        "status": "success",
        "data": {
            "backend_status": "Operational",
            "backend_reachable": True,
            "elasticsearch_status": "Connected"
            if bool(elastic.get("reachable", False))
            else "Disconnected",
            "elasticsearch_connected": bool(elastic.get("reachable", False)),
            "index_name": pipeline.get("elasticsearch_index"),
            "last_indexed_event_timestamp": elastic.get("last_indexed_event_timestamp"),
            "kibana_reachable": bool(elastic.get("kibana_reachable", False)),
            "kibana_status": elastic.get("kibana_status", "disconnected"),
            "kibana_url": pipeline.get("kibana_url"),
        },
    }
