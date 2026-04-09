from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Event

router = APIRouter()


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


@router.get("/logs")
def get_logs(db: Session = Depends(get_db)) -> dict[str, object]:
    events = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).all()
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
        }
        for event in events
    ]

    return {
        "status": "success",
        "total": len(data),
        "data": data,
    }
