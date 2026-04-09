from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Device

router = APIRouter()


@router.get("/devices")
def get_devices(db: Session = Depends(get_db)) -> dict[str, object]:
    devices = db.query(Device).order_by(Device.id.asc()).all()
    data = [
        {
            "id": device.device_id,
            "name": device.name,
            "type": device.type,
            "location": device.location,
            "status": device.status,
            "last_seen": device.last_seen,
            "security_state": device.security_state,
            "battery": device.battery,
            "signal": device.signal,
            "health": device.health,
            "telemetry_state": device.telemetry_state,
        }
        for device in devices
    ]

    return {
        "status": "success",
        "total": len(data),
        "data": data,
    }
