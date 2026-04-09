from fastapi import APIRouter

from app.mock_data.data import MOCK_SETTINGS

router = APIRouter()


@router.get("/settings")
def get_settings():
    return {
        "status": "success",
        "data": MOCK_SETTINGS,
    }
