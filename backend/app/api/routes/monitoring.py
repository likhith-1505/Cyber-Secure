from fastapi import APIRouter

from app.mock_data.data import MOCK_MONITORING

router = APIRouter()


@router.get("/monitoring")
def get_monitoring():
    return {
        "status": "success",
        "data": MOCK_MONITORING,
    }
