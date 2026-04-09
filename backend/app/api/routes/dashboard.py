from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, Event
from app.services import check_elasticsearch_health, elasticsearch_summary, get_pipeline_info

router = APIRouter()


SEVERITY_COLORS = {
    "Critical": "#ef4444",
    "High": "#f97316",
    "Medium": "#a855f7",
    "Low": "#22c55e",
}

INTRUSION_EVENT_TYPES = {
    "motion_detected",
    "unknown_device_attempt",
    "camera_human_detected",
    "lock_access_denied",
    "window_glass_break",
    "window_glass_break_detected",
}

FAILED_ACCESS_EVENT_HINTS = (
    "lock_access_denied",
    "access_denied",
    "login_failed",
    "failed_access",
    "unknown_device_attempt",
)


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


def _relative_time_text(timestamp: datetime | None, now: datetime) -> str:
    value = _to_utc(timestamp)
    if value is None:
        return "Unknown"

    delta_seconds = max(0, int((now - value).total_seconds()))
    if delta_seconds < 60:
        return "Just now"
    if delta_seconds < 3600:
        return f"{delta_seconds // 60} min ago"
    if delta_seconds < 86400:
        return f"{delta_seconds // 3600} hr ago"
    return value.strftime("%Y-%m-%d %H:%M")


def _normalize_event_type(value: str | None) -> str:
    if not value:
        return ""
    return value.strip().lower().replace(" ", "_")


def _is_intrusion_event(event_type: str) -> bool:
    normalized = _normalize_event_type(event_type)
    return normalized in INTRUSION_EVENT_TYPES or "intrusion" in normalized


def _is_failed_access_event(event_type: str) -> bool:
    normalized = _normalize_event_type(event_type)
    return any(token in normalized for token in FAILED_ACCESS_EVENT_HINTS)


def _kibana_status_display(value: str) -> str:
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


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db)) -> dict[str, object]:
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_ago = now - timedelta(days=1)

    devices = db.query(Device).all()
    events = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).all()
    alerts = db.query(Alert).order_by(Alert.created_at.desc(), Alert.id.desc()).all()

    total_devices = len(devices)
    devices_online = sum(1 for device in devices if (device.status or "").strip().lower() == "online")
    active_alerts = sum(
        1
        for alert in alerts
        if (alert.status or "").strip().lower() in {"open", "investigating"}
    )

    events_today = [
        event for event in events if (event_time := _to_utc(event.timestamp)) is not None and event_time >= today_start
    ]
    events_last_24h = [
        event for event in events if (event_time := _to_utc(event.timestamp)) is not None and event_time >= day_ago
    ]
    alerts_last_24h = [
        alert for alert in alerts if (alert_time := _to_utc(alert.timestamp)) is not None and alert_time >= day_ago
    ]

    intrusion_events_today = sum(
        1 for event in events_today if _is_intrusion_event(event.event_type)
    )
    failed_access_attempts = sum(
        1 for event in events_today if _is_failed_access_event(event.event_type)
    )
    critical_incidents = sum(
        1
        for event in events_last_24h
        if _normalize_severity(event.severity) == "Critical"
    ) + sum(
        1
        for alert in alerts_last_24h
        if _normalize_severity(alert.severity) == "Critical"
    )

    alerts_over_time = []
    for offset in range(23, -1, -1):
        bucket_start = (now - timedelta(hours=offset)).replace(minute=0, second=0, microsecond=0)
        bucket_end = bucket_start + timedelta(hours=1)

        alert_count = sum(
            1
            for alert in alerts
            if (alert_time := _to_utc(alert.timestamp)) is not None
            and bucket_start <= alert_time < bucket_end
        )
        alerts_over_time.append(
            {
                "hour": bucket_start.strftime("%H:00"),
                "alerts": alert_count,
            }
        )

    severity_counts = {severity: 0 for severity in ["Critical", "High", "Medium", "Low"]}
    for alert in alerts_last_24h:
        severity_counts[_normalize_severity(alert.severity)] += 1
    for event in events_last_24h:
        severity_counts[_normalize_severity(event.severity)] += 1

    severity_data = [
        {
            "name": severity,
            "value": severity_counts[severity],
            "color": SEVERITY_COLORS[severity],
        }
        for severity in ["Critical", "High", "Medium", "Low"]
    ]

    zone_counts: dict[str, int] = {}
    for event in events_today:
        zone = (event.location or "Unknown").strip() or "Unknown"
        zone_counts[zone] = zone_counts.get(zone, 0) + 1
    events_by_zone = [
        {"zone": zone, "events": count}
        for zone, count in sorted(zone_counts.items(), key=lambda item: item[1], reverse=True)[:5]
    ]

    device_names = {device.name for device in devices if (device.name or "").strip()}
    offline_devices = {
        device.name
        for device in devices
        if (device.name or "").strip() and (device.status or "").strip().lower() != "online"
    }

    devices_with_active_alerts = {
        alert.source_device
        for alert in alerts
        if (alert.source_device or "").strip()
        and (alert.status or "").strip().lower() in {"open", "investigating"}
    }

    devices_with_recent_activity = {
        event.source
        for event in events_last_24h
        if (event.source or "").strip()
    }

    healthy_devices = {
        name
        for name in device_names
        if name not in offline_devices
        and name not in devices_with_active_alerts
        and name in devices_with_recent_activity
    }
    warning_devices = {
        name
        for name in device_names
        if name not in offline_devices and name not in healthy_devices
    }

    device_health = [
        {"label": "Healthy", "value": len(healthy_devices), "color": "text-emerald-300"},
        {"label": "Warning", "value": len(warning_devices), "color": "text-amber-300"},
        {"label": "Offline", "value": len(offline_devices), "color": "text-rose-300"},
    ]

    combined_activity: list[dict[str, object]] = []
    for event in events[:12]:
        event_time = _to_utc(event.timestamp)
        combined_activity.append(
            {
                "timestamp": event_time,
                "time": _relative_time_text(event_time, now),
                "action": f"Event: {(event.event_type or 'unknown_event').replace('_', ' ').title()}",
                "zone": event.location or "Unknown",
                "level": _normalize_severity(event.severity),
                "_sort": event_time or datetime.min.replace(tzinfo=timezone.utc),
            }
        )

    for alert in alerts[:12]:
        alert_time = _to_utc(alert.timestamp)
        combined_activity.append(
            {
                "timestamp": alert_time,
                "time": _relative_time_text(alert_time, now),
                "action": f"Alert: {alert.title or 'Security alert'}",
                "zone": alert.location or "Unknown",
                "level": _normalize_severity(alert.severity),
                "_sort": alert_time or datetime.min.replace(tzinfo=timezone.utc),
            }
        )

    combined_activity.sort(key=lambda item: item["_sort"], reverse=True)
    live_activity = [
        {
            "time": item["time"],
            "action": item["action"],
            "zone": item["zone"],
            "level": item["level"],
        }
        for item in combined_activity[:6]
    ]

    recent_alerts = [
        {
            "id": alert.alert_id,
            "type": alert.title,
            "zone": alert.location,
            "severity": _normalize_severity(alert.severity),
            "status": alert.status,
        }
        for alert in alerts[:6]
    ]

    pipeline_info = get_pipeline_info()
    elastic_health = check_elasticsearch_health()
    elastic_summary = elasticsearch_summary()
    kibana_status = str(elastic_health.get("kibana_status", "disconnected"))

    total_indexed_docs = 0
    if elastic_summary.get("status") == "success":
        summary_data = elastic_summary.get("data", {})
        if isinstance(summary_data, dict):
            total_indexed_docs = int(summary_data.get("total_events", 0) or 0)

    elasticsearch_pipeline = [
        {
            "name": "Connection",
            "status": "Connected" if bool(elastic_health.get("reachable", False)) else "Disconnected",
            "metric": elastic_health.get("cluster_status", "unknown"),
        },
        {
            "name": "Target Index",
            "status": "Available" if bool(elastic_health.get("index_exists", False)) else "Missing",
            "metric": str(pipeline_info.get("elasticsearch_index") or "Not configured"),
        },
        {
            "name": "Last Indexed Event",
            "status": "Tracked"
            if bool(elastic_health.get("last_indexed_event_timestamp"))
            else "No data",
            "metric": str(elastic_health.get("last_indexed_event_timestamp") or "Not available"),
        },
        {
            "name": "Indexed Docs",
            "status": "Reported" if total_indexed_docs > 0 else "No docs",
            "metric": f"{total_indexed_docs:,}",
        },
    ]

    kibana_configured = bool(pipeline_info.get("kibana_url"))
    kibana_snapshot = [
        {
            "label": "Kibana Status",
            "value": _kibana_status_display(kibana_status),
        },
        {
            "label": "Kibana URL",
            "value": str(pipeline_info.get("kibana_url") or "Not configured"),
        },
        {
            "label": "Data View / Index",
            "value": "Available" if bool(elastic_health.get("index_exists", False)) else "Unavailable",
        },
        {
            "label": "Analytics Endpoint",
            "value": "Healthy" if elastic_summary.get("status") == "success" else "Degraded",
        },
        {
            "label": "Last Sync",
            "value": str(elastic_health.get("last_indexed_event_timestamp") or "No indexed event yet"),
        },
    ]

    if kibana_status == "connected":
        kibana_status_note = {
            "status": "connected",
            "title": "Kibana connected",
            "detail": "Backend successfully reached Kibana API over the configured URL.",
        }
    elif kibana_status == "reachable":
        kibana_status_note = {
            "status": "reachable",
            "title": "Kibana reachable",
            "detail": "Kibana endpoint is reachable, but API identity could not be fully confirmed.",
        }
    elif kibana_status == "configured_unverified":
        kibana_status_note = {
            "status": "configured_unverified",
            "title": "Kibana configured (TLS unverified)",
            "detail": "Kibana URL is configured, but TLS certificate verification did not pass.",
        }
    elif kibana_status == "error":
        kibana_status_note = {
            "status": "error",
            "title": "Kibana check error",
            "detail": str(elastic_health.get("kibana", {}).get("error") or "Unexpected Kibana check error"),
        }
    elif kibana_configured:
        kibana_status_note = {
            "status": "disconnected",
            "title": "Kibana disconnected",
            "detail": "Kibana URL is configured but currently unreachable from backend.",
        }
    else:
        kibana_status_note = {
            "status": "disconnected",
            "title": "Kibana not configured",
            "detail": "Set KIBANA_URL to enable direct analytics links",
        }
    
    return {
        "status": "success",
        "data": {
            "summary": {
                "total_devices": total_devices,
                "devices_online": devices_online,
                "active_alerts": active_alerts,
                "intrusion_events_today": intrusion_events_today,
                "failed_access_attempts": failed_access_attempts,
                "critical_incidents_24h": critical_incidents,
                "events_last_24h": len(events_last_24h),
            },
            "alerts_over_time": alerts_over_time,
            "eventsByZoneData": events_by_zone,
            "deviceHealth": device_health,
            "recentAlerts": recent_alerts,
            "liveActivity": live_activity,
            "severityData": severity_data,
            "elasticsearchPipeline": elasticsearch_pipeline,
            "kibanaSnapshot": kibana_snapshot,
            "kibanaStatusNote": kibana_status_note,
        },
    }
