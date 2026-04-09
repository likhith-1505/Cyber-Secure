from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert

router = APIRouter()


@router.get("/alerts")
def get_alerts(db: Session = Depends(get_db)) -> dict[str, object]:
    alerts = db.query(Alert).order_by(Alert.timestamp.desc()).all()
    data = [
        {
            "id": alert.alert_id,
            "title": alert.title,
            "severity": alert.severity,
            "source_device": alert.source_device,
            "source_type": alert.source_type,
            "timestamp": alert.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "location": alert.location,
            "status": alert.status,
        }
        for alert in alerts
    ]

    return {
        "status": "success",
        "total": len(data),
        "data": data,
    }
