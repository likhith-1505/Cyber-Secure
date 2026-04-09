from fastapi import APIRouter

from app.mock_data.data import MOCK_ABOUT

router = APIRouter()


@router.get("/about")
def get_about():
    return {
        "status": "success",
        "data": MOCK_ABOUT,
    }
