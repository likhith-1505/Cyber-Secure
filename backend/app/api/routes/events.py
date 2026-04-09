from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Event
from app.schemas import EventCreate
from app.services import generate_alerts_for_event, index_event_to_elasticsearch

router = APIRouter()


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


@router.post("/events")
def create_event(payload: EventCreate, db: Session = Depends(get_db)) -> dict[str, object]:
    event_time = payload.timestamp or datetime.now(timezone.utc)
    if event_time.tzinfo is None:
        event_time = event_time.replace(tzinfo=timezone.utc)

    event = Event(
        event_id=f"LOG-{uuid4().hex[:8].upper()}",
        event_type=payload.event_type,
        source=payload.source_device,
        source_type=infer_source_type(payload.source_device),
        timestamp=event_time,
        severity=payload.severity,
        action_taken=payload.action_taken,
        location=payload.room_location,
        pipeline_status=payload.pipeline_status,
    )

    db.add(event)
    generated_alerts = generate_alerts_for_event(db, event)
    db.commit()
    db.refresh(event)

    index_event_to_elasticsearch(event)

    return {
        "status": "success",
        "generated_alerts": len(generated_alerts),
        "data": {
            "id": event.event_id,
            "event_type": event.event_type,
            "source": event.source,
            "source_type": event.source_type,
            "timestamp": event.timestamp.isoformat(timespec="seconds"),
            "severity": event.severity,
            "action_taken": event.action_taken,
            "location": event.location,
            "pipeline_status": event.pipeline_status,
        },
    }
