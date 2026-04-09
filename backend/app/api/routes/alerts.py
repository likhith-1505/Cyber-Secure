from fastapi import APIRouter

from app.mock_data.data import MOCK_ALERTS

router = APIRouter()


@router.get("/alerts")
def get_alerts() -> dict[str, object]:
    return {
        "status": "success",
        "total": len(MOCK_ALERTS),
        "data": MOCK_ALERTS,
    }
