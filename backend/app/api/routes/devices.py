from fastapi import APIRouter

from app.mock_data.data import MOCK_DEVICES

router = APIRouter()


@router.get("/devices")
def get_devices() -> dict[str, object]:
    return {
        "status": "success",
        "total": len(MOCK_DEVICES),
        "data": MOCK_DEVICES,
    }
