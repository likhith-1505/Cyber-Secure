from fastapi import APIRouter

from app.mock_data.data import MOCK_INTEGRATIONS

router = APIRouter()


@router.get("/integrations")
def get_integrations():
    return {
        "status": "success",
        "total": len(MOCK_INTEGRATIONS["integrations"]),
        "data": MOCK_INTEGRATIONS["integrations"],
    }
