import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Event, EventTelemetry

router = APIRouter()


def _to_utc_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat(timespec="seconds")


@router.get("/reports/incident")
def generate_incident_report(
    event_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    event: Event | None
    if event_id:
        event = db.query(Event).filter(Event.event_id == event_id.strip()).first()
    else:
        event = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).first()

    if event is None:
        raise HTTPException(status_code=404, detail="No event found for report generation")

    telemetry = db.query(EventTelemetry).filter(EventTelemetry.event_id == event.event_id).first()

    detection_details = None
    if telemetry and telemetry.detection_details:
        try:
            parsed = json.loads(telemetry.detection_details)
            if isinstance(parsed, list):
                detection_details = parsed
        except json.JSONDecodeError:
            detection_details = None

    report = {
        "report_generated_at": _to_utc_iso(datetime.now(timezone.utc)),
        "event_id": event.event_id,
        "event_type": event.event_type,
        "timestamp": _to_utc_iso(event.timestamp),
        "device_name": (telemetry.device_name if telemetry else None) or event.source,
        "location": event.location,
        "severity": event.severity,
        "detection_details": detection_details,
        "confidence_score": telemetry.highest_confidence if telemetry else None,
        "annotated_image_path": (
            telemetry.annotated_image_path if telemetry else None
        ) or (
            telemetry.capture_reference if telemetry else None
        ),
        "action_taken": event.action_taken,
        "pipeline_status": event.pipeline_status,
    }

    return {
        "status": "success",
        "data": report,
    }