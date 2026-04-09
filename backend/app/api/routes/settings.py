from datetime import datetime, timezone

from fastapi import APIRouter

from app.services import get_pipeline_info

router = APIRouter()


@router.get("/settings")
def get_settings():
    pipeline = get_pipeline_info()

    runtime_timezone = datetime.now(timezone.utc).astimezone().tzname() or "UTC"

    return {
        "status": "success",
        "data": {
            "security_preferences": {
                "away_mode": None,
                "login_protection": None,
                "intrusion_sensitivity": None,
                "note": "No persisted security settings store is configured yet.",
            },
            "device_security": {
                "device_auto_block": None,
                "motion_sensitivity": None,
                "camera_recording": None,
                "note": "No persisted device security settings store is configured yet.",
            },
            "alert_preferences": {
                "alert_notifications": None,
                "email_alerts": None,
                "escalation_window": {
                    "value": "Not configured",
                    "hint": "Persistence for alert workflow settings is not implemented.",
                },
            },
            "monitoring_preferences": {
                "live_dashboard_refresh": {
                    "value": "Client managed",
                    "hint": "Dashboard refresh interval is currently managed by the frontend runtime.",
                },
                "incident_timeline_window": {
                    "value": "Last 24 hours",
                    "hint": "Timeline windows are computed from recent database records.",
                },
                "device_health_polling": {
                    "value": "Event driven",
                    "hint": "Device health values are derived from current device and event state.",
                },
            },
            "integration_preferences": {
                "elasticsearch_retention": {
                    "value": "Not exposed",
                    "hint": "Retention policy is managed in Elasticsearch and not currently surfaced by this API.",
                },
                "kibana_sync_preference": {
                    "value": "Configured" if bool(pipeline.get("kibana_url")) else "Not configured",
                    "hint": str(pipeline.get("kibana_url") or "Set KIBANA_URL to enable Kibana integration."),
                },
                "telemetry_index_pattern": {
                    "value": str(pipeline.get("elasticsearch_index") or "Not configured"),
                    "hint": "Derived from backend Elasticsearch index configuration.",
                },
            },
            "system_preferences": {
                "theme_appearance": {
                    "value": "Dark",
                    "hint": "Theme is currently controlled by the frontend design system.",
                },
                "timezone": {
                    "value": runtime_timezone,
                    "hint": "Derived from current server runtime timezone.",
                },
                "audit_log_verbosity": {
                    "value": "Standard",
                    "hint": "Verbosity controls are not yet persisted through backend settings.",
                },
            },
        },
    }
