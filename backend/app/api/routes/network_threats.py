from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import AuthFailureAttempt, Event
from app.services import get_quarantine_snapshot

router = APIRouter()

NETWORK_SECURITY_EVENT_TYPES = {
    "unknown_device_attempt",
    "repeated_auth_failure",
    "device_quarantined",
}


def _to_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat(timespec="seconds")


@router.get("/network-threats")
def get_network_threat_monitor(db: Session = Depends(get_db)) -> dict[str, object]:
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    attempts_today = (
        db.query(AuthFailureAttempt)
        .filter(AuthFailureAttempt.created_at >= day_start)
        .order_by(AuthFailureAttempt.created_at.desc(), AuthFailureAttempt.id.desc())
        .all()
    )
    failed_auth_attempts_today = len(attempts_today)

    by_identifier: dict[str, dict[str, object]] = {}
    for attempt in attempts_today:
        key = attempt.source_identifier
        item = by_identifier.get(key)
        if item is None:
            item = {
                "identifier": key,
                "device_id": attempt.device_id,
                "source_device": attempt.source_device,
                "attempts_today": 0,
                "latest_reason": attempt.reason,
                "latest_failure_count": int(attempt.failure_count or 0),
                "latest_seen": attempt.created_at,
                "quarantined": bool(attempt.quarantined),
            }
            by_identifier[key] = item

        item["attempts_today"] = int(item["attempts_today"]) + 1
        if attempt.created_at and (item["latest_seen"] is None or attempt.created_at > item["latest_seen"]):
            item["latest_seen"] = attempt.created_at
            item["latest_reason"] = attempt.reason
            item["latest_failure_count"] = int(attempt.failure_count or 0)
            item["quarantined"] = bool(attempt.quarantined)

    suspicious_devices = sorted(
        by_identifier.values(),
        key=lambda item: (int(item["attempts_today"]), int(item["latest_failure_count"])),
        reverse=True,
    )[:10]

    quarantine_snapshot = get_quarantine_snapshot()

    latest_network_event = (
        db.query(Event)
        .filter(Event.event_type.in_(NETWORK_SECURITY_EVENT_TYPES))
        .order_by(Event.timestamp.desc(), Event.id.desc())
        .first()
    )

    latest_network_event_payload: dict[str, object] | None = None
    if latest_network_event is not None:
        latest_network_event_payload = {
            "event_id": latest_network_event.event_id,
            "event_type": latest_network_event.event_type,
            "source": latest_network_event.source,
            "source_type": latest_network_event.source_type,
            "severity": latest_network_event.severity,
            "location": latest_network_event.location,
            "action_taken": latest_network_event.action_taken,
            "timestamp": _to_iso(latest_network_event.timestamp),
        }

    return {
        "status": "success",
        "data": {
            "failed_auth_attempts_today": failed_auth_attempts_today,
            "suspicious_unknown_devices": [
                {
                    **item,
                    "latest_seen": _to_iso(item["latest_seen"]),
                }
                for item in suspicious_devices
            ],
            "blocked_or_quarantined_devices": quarantine_snapshot,
            "latest_network_security_event": latest_network_event_payload,
            "quarantine_policy": {
                "trigger_after_failures": 5,
                "window_seconds": 180,
                "quarantine_seconds": 300,
            },
        },
    }