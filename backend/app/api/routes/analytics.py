from fastapi import APIRouter

from app.mock_data.data import MOCK_ANALYTICS

router = APIRouter()


@router.get("/analytics")
def get_analytics():
    return {
        "status": "success",
        "data": MOCK_ANALYTICS,
    }
