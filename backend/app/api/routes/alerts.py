from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert
from app.schemas import AlertStatusUpdate

router = APIRouter()


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def serialize_alert(alert: Alert) -> dict[str, object]:
    timestamp = _to_utc(alert.timestamp)
    return {
        "id": alert.alert_id,
        "title": alert.title,
        "severity": alert.severity,
        "source_device": alert.source_device,
        "source_type": alert.source_type,
        "timestamp": timestamp.isoformat(timespec="seconds") if timestamp else None,
        "location": alert.location,
        "status": alert.status,
    }


@router.get("/alerts")
def get_alerts(db: Session = Depends(get_db)) -> dict[str, object]:
    alerts = db.query(Alert).order_by(Alert.created_at.desc(), Alert.id.desc()).all()
    data = [serialize_alert(alert) for alert in alerts]

    return {
        "status": "success",
        "total": len(data),
        "data": data,
    }


@router.get("/alerts/{alert_id}")
def get_alert(alert_id: str, db: Session = Depends(get_db)) -> dict[str, object]:
    alert = db.query(Alert).filter(Alert.alert_id == alert_id).first()
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found")

    return {
        "status": "success",
        "data": serialize_alert(alert),
    }


@router.patch("/alerts/{alert_id}/status")
def update_alert_status(
    alert_id: str,
    payload: AlertStatusUpdate,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    alert = db.query(Alert).filter(Alert.alert_id == alert_id).first()
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.status = payload.status
    db.commit()
    db.refresh(alert)

    return {
        "status": "success",
        "data": serialize_alert(alert),
    }
