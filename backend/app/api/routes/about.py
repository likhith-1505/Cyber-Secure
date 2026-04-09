from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, Event
from app.services import check_elasticsearch_health, get_pipeline_info

router = APIRouter()


@router.get("/about")
def get_about(db: Session = Depends(get_db)):
    pipeline = get_pipeline_info()
    elastic = check_elasticsearch_health()

    device_count = db.query(Device).count()
    event_count = db.query(Event).count()
    alert_count = db.query(Alert).count()

    return {
        "status": "success",
        "data": {
            "badge_text": "Smart Home Security Platform",
            "hero_title": "Cyber-Secure Smart Home Intrusion Detection System",
            "hero_description": "Operational security platform with live telemetry ingestion, alerting, and monitoring dashboards.",
            "short_overview": "Cyber-Secure unifies device telemetry, event logs, alerts, and analytics in one operator-focused workflow.",
            "problem_statement": "Home security telemetry is often fragmented across multiple tools, making investigations slow and inconsistent.",
            "architecture_summary": "SQLite remains the source of truth for device, event, and alert data while Elasticsearch and Kibana extend search and analytics visibility.",
            "technology_stack": [
                "Frontend: React + Vite + Tailwind CSS",
                "Backend: FastAPI + SQLAlchemy + SQLite",
                "Visualization: Recharts",
                "Observability: Elasticsearch + Kibana",
            ],
            "elasticsearch_kibana_role": "Elasticsearch indexes event telemetry for fast retrieval while Kibana provides exploratory analytics and dashboarding.",
            "future_scope": [
                "Persist editable settings in the backend",
                "Expand incident response automation",
                "Add external SIEM/webhook forwarding",
            ],
            "why_this_system_matters": "The platform improves incident response by turning raw telemetry into actionable and timely security context.",
            "team_members": [
                "Likhith Kumar B",
                "Sumita M",
                "Sohan Roy",
                "SuryaPrakash",
            ],
            "product_name": "Cyber-Secure Smart Home Intrusion Detection System",
            "version": "0.1.0",
            "release_date": str(date.today()),
            "description": "Real-time smart home intrusion detection and operational monitoring platform.",
            "features": [
                "Live dashboard powered by device/event/alert data",
                "Real event logs and alert triage workflow",
                "SQLite-first analytics and Elasticsearch-backed search",
                "Monitoring and integration status visibility",
            ],
            "status": "Active Development",
            "runtime_snapshot": {
                "devices": device_count,
                "events": event_count,
                "alerts": alert_count,
                "elasticsearch_connected": bool(elastic.get("reachable", False)),
                "elasticsearch_index": pipeline.get("elasticsearch_index"),
                "kibana_configured": bool(pipeline.get("kibana_url")),
            },
        },
    }
