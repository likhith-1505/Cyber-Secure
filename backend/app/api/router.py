from fastapi import APIRouter

from app.api.routes.alerts import router as alerts_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.devices import router as devices_router
from app.api.routes.logs import router as logs_router

api_router = APIRouter(prefix="/api")

api_router.include_router(dashboard_router)
api_router.include_router(devices_router)
api_router.include_router(alerts_router)
api_router.include_router(logs_router)
