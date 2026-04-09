from fastapi import APIRouter

from app.mock_data.data import MOCK_DASHBOARD

router = APIRouter()


@router.get("/dashboard")
def get_dashboard() -> dict[str, object]:
    return {
        "status": "success",
        "data": MOCK_DASHBOARD,
    }
