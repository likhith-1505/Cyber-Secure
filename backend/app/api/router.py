from fastapi import APIRouter

from app.api.routes.about import router as about_router
from app.api.routes.alerts import router as alerts_router
from app.api.routes.analytics import router as analytics_router
from app.api.routes.camera_intelligence import router as camera_intelligence_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.devices import router as devices_router
from app.api.routes.employees import router as employees_router
from app.api.routes.events import router as events_router
from app.api.routes.integrations import router as integrations_router
from app.api.routes.logs import router as logs_router
from app.api.routes.monitoring import router as monitoring_router
from app.api.routes.network_threats import router as network_threats_router
from app.api.routes.notifications import router as notifications_router
from app.api.routes.reports import router as reports_router
from app.api.routes.search import router as search_router
from app.api.routes.settings import router as settings_router

api_router = APIRouter(prefix="/api")

api_router.include_router(dashboard_router)
api_router.include_router(devices_router)
api_router.include_router(employees_router)
api_router.include_router(alerts_router)
api_router.include_router(logs_router)
api_router.include_router(events_router)
api_router.include_router(analytics_router)
api_router.include_router(camera_intelligence_router)
api_router.include_router(search_router)
api_router.include_router(monitoring_router)
api_router.include_router(network_threats_router)
api_router.include_router(notifications_router)
api_router.include_router(reports_router)
api_router.include_router(integrations_router)
api_router.include_router(settings_router)
api_router.include_router(about_router)
