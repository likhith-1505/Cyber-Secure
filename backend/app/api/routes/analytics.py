from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Event
from app.services import elasticsearch_summary, recent_events

router = APIRouter()

SEVERITY_COLORS = {
    "Critical": "#ef4444",
    "High": "#f97316",
    "Medium": "#a855f7",
    "Low": "#22c55e",
}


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
    if normalized == "low":
        return "Low"
    return "Low"


def _format_percent_change(current: int, previous: int) -> str:
    if previous == 0:
        if current == 0:
            return "No change vs yesterday"
        return "New activity vs yesterday"
    delta = ((current - previous) / previous) * 100
    direction = "+" if delta >= 0 else ""
    return f"{direction}{delta:.1f}% vs yesterday"


def _categorize_event_type(event_type: str) -> str:
    value = (event_type or "").strip().lower()
    if any(token in value for token in ["door", "lock", "access", "login", "auth"]):
        return "Access Control"
    if any(token in value for token in ["motion", "presence", "occupancy"]):
        return "Motion Analytics"
    if any(token in value for token in ["network", "gateway", "handshake", "packet"]):
        return "Network Anomaly"
    if any(token in value for token in ["camera", "video", "frame", "image"]):
        return "Camera Integrity"
    if any(token in value for token in ["pipeline", "index", "ingest", "telemetry"]):
        return "Pipeline Health"
    return "General Security"


def _build_analytics_payload(events: list[Event], alerts: list[Alert]) -> dict[str, object]:
    now = datetime.now(timezone.utc)
    start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_yesterday = start_today - timedelta(days=1)
    start_7d = start_today - timedelta(days=6)
    start_24h = now - timedelta(hours=23)

    events_today = []
    events_yesterday = []
    events_last_7d = []
    events_last_24h = []

    for event in events:
        event_time = _to_utc(event.timestamp)
        if event_time is None:
            continue
        if event_time >= start_today:
            events_today.append(event)
        elif event_time >= start_yesterday:
            events_yesterday.append(event)
        if event_time >= start_7d:
            events_last_7d.append(event)
        if event_time >= start_24h:
            events_last_24h.append(event)

    alerts_open_or_investigating = [
        alert for alert in alerts if (alert.status or "").strip().lower() in {"open", "investigating"}
    ]
    critical_alerts = [
        alert for alert in alerts if _normalize_severity(alert.severity) == "Critical"
    ]

    indexed_today = sum(
        1
        for event in events_today
        if (event.pipeline_status or "").strip().lower() == "indexed"
    )
    indexed_yesterday = sum(
        1
        for event in events_yesterday
        if (event.pipeline_status or "").strip().lower() == "indexed"
    )

    pipeline_accuracy = 0.0
    if events_today:
        pipeline_accuracy = (indexed_today / len(events_today)) * 100

    suspicious_devices = {
        alert.source_device
        for alert in alerts_open_or_investigating
        if (alert.source_device or "").strip()
    }
    for event in events_last_24h:
        if _normalize_severity(event.severity) in {"High", "Critical"} and (event.source or "").strip():
            suspicious_devices.add(event.source)

    escalation_rate = 0.0
    if alerts:
        escalation_rate = (len(alerts_open_or_investigating) / len(alerts)) * 100

    summary_cards = [
        {
            "title": "Events Indexed Today",
            "value": f"{indexed_today:,}",
            "trend": _format_percent_change(indexed_today, indexed_yesterday),
            "icon": "Database",
        },
        {
            "title": "Alert Escalation Rate",
            "value": f"{escalation_rate:.1f}%",
            "trend": f"{len(alerts_open_or_investigating)} of {len(alerts)} alerts in triage",
            "icon": "ShieldAlert",
        },
        {
            "title": "Suspicious Device Count",
            "value": str(len(suspicious_devices)),
            "trend": f"{len(alerts_open_or_investigating)} under active review",
            "icon": "AlertTriangle",
        },
        {
            "title": "Detection Accuracy",
            "value": f"{pipeline_accuracy:.1f}%",
            "trend": f"{len(events_today) - indexed_today} not indexed today",
            "icon": "CircleGauge",
        },
    ]

    daily_threat_counts: dict[str, int] = {}
    for offset in range(6, -1, -1):
        day = start_today - timedelta(days=offset)
        key = day.strftime("%a")
        day_start = day
        day_end = day + timedelta(days=1)
        high_critical_events = sum(
            1
            for event in events
            if (event_time := _to_utc(event.timestamp)) is not None
            and day_start <= event_time < day_end
            and _normalize_severity(event.severity) in {"High", "Critical"}
        )
        high_critical_alerts = sum(
            1
            for alert in alerts
            if (alert_time := _to_utc(alert.timestamp)) is not None
            and day_start <= alert_time < day_end
            and _normalize_severity(alert.severity) in {"High", "Critical"}
        )
        daily_threat_counts[key] = high_critical_events + high_critical_alerts

    values = list(daily_threat_counts.values())
    baseline_level = round(sum(values) / len(values)) if values else 0
    threat_trend_data = [
        {
            "day": day,
            "threats": count,
            "baseline": baseline_level,
        }
        for day, count in daily_threat_counts.items()
    ]

    hourly_counts = {hour: 0 for hour in range(24)}
    for event in events_last_24h:
        event_time = _to_utc(event.timestamp)
        if event_time is None:
            continue
        hourly_counts[event_time.hour] += 1

    event_volume_data = [
        {
            "hour": f"{hour:02d}:00",
            "volume": hourly_counts[hour],
        }
        for hour in range(24)
    ]

    zone_counter = Counter(
        (event.location or "Unknown")
        for event in events_last_7d
        if (event.location or "").strip()
    )
    targeted_zones_data = [
        {"zone": zone, "hits": hits}
        for zone, hits in zone_counter.most_common(5)
    ]

    severity_counter = Counter(_normalize_severity(alert.severity) for alert in alerts)
    severity_distribution_data = [
        {
            "name": severity,
            "value": severity_counter.get(severity, 0),
            "color": SEVERITY_COLORS[severity],
        }
        for severity in ["Critical", "High", "Medium", "Low"]
    ]

    category_counter = Counter(
        _categorize_event_type(event.event_type) for event in events_last_7d
    )
    top_categories_data = [
        {"category": category, "count": count}
        for category, count in category_counter.most_common(5)
    ]

    device_metrics: dict[str, dict[str, int]] = defaultdict(
        lambda: {"events": 0, "high": 0, "critical": 0, "open_alerts": 0}
    )
    for event in events_last_7d:
        device = (event.source or "Unknown Device").strip() or "Unknown Device"
        metrics = device_metrics[device]
        metrics["events"] += 1
        severity = _normalize_severity(event.severity)
        if severity == "High":
            metrics["high"] += 1
        if severity == "Critical":
            metrics["critical"] += 1

    for alert in alerts_open_or_investigating:
        device = (alert.source_device or "Unknown Device").strip() or "Unknown Device"
        metrics = device_metrics[device]
        metrics["open_alerts"] += 1

    anomaly_summary = []
    for device, metrics in device_metrics.items():
        score = min(
            100,
            (metrics["critical"] * 35)
            + (metrics["high"] * 18)
            + (metrics["open_alerts"] * 22)
            + min(metrics["events"], 15),
        )

        if metrics["critical"] > 0:
            anomaly = f"{metrics['critical']} critical incidents detected in last 7 days"
        elif metrics["high"] > 0:
            anomaly = f"{metrics['high']} high-severity events observed"
        else:
            anomaly = f"{metrics['events']} telemetry events monitored"

        if metrics["open_alerts"] > 0 or score >= 80:
            status = "Investigating"
        elif score >= 50:
            status = "Monitoring"
        else:
            status = "Stable"

        anomaly_summary.append(
            {
                "device": device,
                "score": int(score),
                "anomaly": anomaly,
                "status": status,
            }
        )

    anomaly_summary.sort(key=lambda item: item["score"], reverse=True)
    anomaly_summary = anomaly_summary[:5]

    combined_incidents = []
    for alert in alerts:
        alert_time = _to_utc(alert.timestamp)
        if alert_time is None:
            continue
        combined_incidents.append(
            {
                "time": alert_time,
                "title": alert.title or "Security alert",
                "detail": (
                    f"{_normalize_severity(alert.severity)} alert from {alert.source_device or 'Unknown device'}"
                ),
                "level": _normalize_severity(alert.severity),
            }
        )

    for event in events:
        event_time = _to_utc(event.timestamp)
        if event_time is None:
            continue
        severity = _normalize_severity(event.severity)
        if severity not in {"High", "Critical"}:
            continue
        combined_incidents.append(
            {
                "time": event_time,
                "title": (event.event_type or "event").replace("_", " ").title(),
                "detail": f"{severity} event from {event.source or 'Unknown device'} at {event.location or 'Unknown location'}",
                "level": severity,
            }
        )

    combined_incidents.sort(key=lambda item: item["time"], reverse=True)
    incident_spike_timeline = [
        {
            "time": item["time"].strftime("%H:%M"),
            "title": item["title"],
            "detail": item["detail"],
            "level": item["level"],
        }
        for item in combined_incidents[:6]
    ]

    return {
        "summary_cards": summary_cards,
        "threat_trend_data": threat_trend_data,
        "event_volume_data": event_volume_data,
        "anomaly_summary": anomaly_summary,
        "targeted_zones_data": targeted_zones_data,
        "severity_distribution_data": severity_distribution_data,
        "top_categories_data": top_categories_data,
        "incident_spike_timeline": incident_spike_timeline,
    }


@router.get("/analytics")
def get_analytics(db: Session = Depends(get_db)):
    events = db.query(Event).all()
    alerts = db.query(Alert).all()
    return {
        "status": "success",
        "data": _build_analytics_payload(events, alerts),
    }


@router.get("/analytics/elasticsearch/summary")
def get_elasticsearch_summary() -> dict[str, object]:
    payload = elasticsearch_summary()
    if payload.get("status") == "error":
        return {
            "status": "error",
            "message": payload.get("message", "Elasticsearch summary unavailable"),
            "data": {
                "total_events": 0,
                "counts_by_severity": {},
                "counts_by_event_type": {},
                "counts_by_room_location": {},
                "latest_indexed_event_timestamp": None,
                "index": None,
            },
        }

    return payload


@router.get("/analytics/elasticsearch/recent")
def get_elasticsearch_recent(size: int = Query(default=20, ge=1, le=200)) -> dict[str, object]:
    payload = recent_events(size=size)
    if payload.get("status") == "error":
        return {
            "status": "error",
            "message": payload.get("message", "Recent events unavailable"),
            "data": [],
            "index": None,
        }

    return payload
