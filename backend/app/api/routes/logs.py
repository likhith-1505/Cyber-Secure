from fastapi import APIRouter

from app.mock_data.data import MOCK_LOGS

router = APIRouter()


@router.get("/logs")
def get_logs() -> dict[str, object]:
    return {
        "status": "success",
        "total": len(MOCK_LOGS),
        "data": MOCK_LOGS,
    }
