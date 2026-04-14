from datetime import datetime, timezone
import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Event, EventTelemetry

router = APIRouter()


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _detection_count(raw_detection_details: str | None) -> int:
    if not raw_detection_details:
        return 0

    try:
        parsed = json.loads(raw_detection_details)
    except json.JSONDecodeError:
        return 0

    return len(parsed) if isinstance(parsed, list) else 0


@router.get("/logs")
def get_logs(db: Session = Depends(get_db)) -> dict[str, object]:
    events = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).all()
    telemetry_records = db.query(EventTelemetry).all()
    telemetry_by_event = {item.event_id: item for item in telemetry_records}

    data = [
        {
            "id": event.event_id,
            "event_type": event.event_type,
            "source": event.source,
            "source_type": event.source_type,
            "timestamp": _to_utc(event.timestamp).isoformat(timespec="seconds")
            if _to_utc(event.timestamp)
            else None,
            "created_at": _to_utc(event.created_at).isoformat(timespec="seconds")
            if _to_utc(event.created_at)
            else None,
            "severity": event.severity,
            "action_taken": event.action_taken,
            "location": event.location,
            "pipeline_status": event.pipeline_status,
            "image_url": telemetry_by_event[event.event_id].image_url if event.event_id in telemetry_by_event else None,
            "capture_reference": telemetry_by_event[event.event_id].capture_reference if event.event_id in telemetry_by_event else None,
            "annotated_image_path": telemetry_by_event[event.event_id].annotated_image_path if event.event_id in telemetry_by_event else None,
            "highest_confidence": telemetry_by_event[event.event_id].highest_confidence if event.event_id in telemetry_by_event else None,
            "detection_count": _detection_count(
                telemetry_by_event[event.event_id].detection_details
            ) if event.event_id in telemetry_by_event else 0,
        }
        for event in events
    ]

    return {
        "status": "success",
        "total": len(data),
        "data": data,
    }
