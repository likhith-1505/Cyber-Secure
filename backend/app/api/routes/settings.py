from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import get_elasticsearch_settings
from app.db.session import get_db
from app.models import Alert, Event, EventTelemetry, NotificationClear, NotificationRead, SystemSetting
from app.services import get_pipeline_info, reset_security_runtime_state
from app.services.elasticsearch_service import get_client

router = APIRouter()


class SettingsUpdateRequest(BaseModel):
    security_preferences: dict[str, object] = Field(default_factory=dict)
    device_security: dict[str, object] = Field(default_factory=dict)
    alert_preferences: dict[str, object] = Field(default_factory=dict)
    system_preferences: dict[str, object] = Field(default_factory=dict)


class DangerActionRequest(BaseModel):
    confirm_text: str


SETTINGS_DEFAULTS: dict[str, str] = {
    "away_mode": "true",
    "alert_notifications": "true",
    "device_auto_block": "true",
    "motion_sensitivity": "7",
    "intrusion_sensitivity": "8",
    "theme_appearance": "dark",
}

SETTINGS_KEYS = set(SETTINGS_DEFAULTS)


def _to_bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _to_int(value: str | None, default: int, min_value: int, max_value: int) -> int:
    if value is None:
        return default
    try:
        parsed = int(value)
    except ValueError:
        return default
    return max(min_value, min(max_value, parsed))


def _normalize_theme(value: str | None) -> str:
    candidate = (value or "").strip().lower()
    if candidate in {"dark", "light", "system"}:
        return candidate
    return SETTINGS_DEFAULTS["theme_appearance"]


def _parse_bounded_int(value: object, default: int, min_value: int, max_value: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = default
    return max(min_value, min(max_value, parsed))


def _serialize_settings(stored: dict[str, str], pipeline: dict[str, object], runtime_timezone: str) -> dict[str, object]:
    return {
        "security_preferences": {
            "away_mode": _to_bool(stored.get("away_mode"), True),
            "login_protection": True,
            "intrusion_sensitivity": _to_int(stored.get("intrusion_sensitivity"), 8, 1, 10),
        },
        "device_security": {
            "device_auto_block": _to_bool(stored.get("device_auto_block"), True),
            "motion_sensitivity": _to_int(stored.get("motion_sensitivity"), 7, 1, 10),
            "camera_recording": True,
        },
        "alert_preferences": {
            "alert_notifications": _to_bool(stored.get("alert_notifications"), True),
            "email_alerts": True,
            "escalation_window": {
                "value": "Immediate",
                "hint": "Alerts are generated in real time when rule conditions are met.",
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
                "value": _normalize_theme(stored.get("theme_appearance")),
                "hint": "Persists selected frontend theme preference.",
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
    }


def _load_settings(db: Session) -> dict[str, str]:
    rows = db.query(SystemSetting).filter(SystemSetting.key.in_(SETTINGS_KEYS)).all()
    loaded = {row.key: row.value for row in rows}
    merged = dict(SETTINGS_DEFAULTS)
    merged.update(loaded)
    return merged


def _save_setting(db: Session, key: str, value: str) -> None:
    existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if existing is None:
        db.add(SystemSetting(key=key, value=value))
        return
    existing.value = value


def _require_confirmation(payload: DangerActionRequest) -> None:
    if (payload.confirm_text or "").strip() != "DELETE":
        raise HTTPException(
            status_code=400,
            detail='Confirmation failed. Send confirm_text exactly as "DELETE".',
        )


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    pipeline = get_pipeline_info()
    runtime_timezone = datetime.now(timezone.utc).astimezone().tzname() or "UTC"
    data = _serialize_settings(_load_settings(db), pipeline, runtime_timezone)

    return {
        "status": "success",
        "data": data,
    }


@router.patch("/settings")
def update_settings(payload: SettingsUpdateRequest, db: Session = Depends(get_db)):
    security = payload.security_preferences or {}
    alerts = payload.alert_preferences or {}
    device_security = payload.device_security or {}
    system = payload.system_preferences or {}

    if "away_mode" in security:
        _save_setting(db, "away_mode", "true" if bool(security.get("away_mode")) else "false")

    if "intrusion_sensitivity" in security:
        value = _parse_bounded_int(security.get("intrusion_sensitivity"), 8, 1, 10)
        _save_setting(db, "intrusion_sensitivity", str(value))

    if "alert_notifications" in alerts:
        _save_setting(
            db,
            "alert_notifications",
            "true" if bool(alerts.get("alert_notifications")) else "false",
        )

    if "device_auto_block" in device_security:
        _save_setting(
            db,
            "device_auto_block",
            "true" if bool(device_security.get("device_auto_block")) else "false",
        )

    if "motion_sensitivity" in device_security:
        value = _parse_bounded_int(device_security.get("motion_sensitivity"), 7, 1, 10)
        _save_setting(db, "motion_sensitivity", str(value))

    if "theme_appearance" in system:
        _save_setting(db, "theme_appearance", _normalize_theme(str(system.get("theme_appearance"))))

    db.commit()

    pipeline = get_pipeline_info()
    runtime_timezone = datetime.now(timezone.utc).astimezone().tzname() or "UTC"

    return {
        "status": "success",
        "message": "Settings updated",
        "data": _serialize_settings(_load_settings(db), pipeline, runtime_timezone),
    }


@router.post("/settings/danger/clear-alerts")
def clear_alerts(payload: DangerActionRequest, db: Session = Depends(get_db)):
    _require_confirmation(payload)
    deleted = db.query(Alert).delete(synchronize_session=False)
    db.commit()
    return {
        "status": "success",
        "message": "Alerts cleared",
        "data": {"deleted_alerts": deleted},
    }


@router.post("/settings/danger/clear-event-logs")
def clear_event_logs(payload: DangerActionRequest, db: Session = Depends(get_db)):
    _require_confirmation(payload)
    deleted_telemetry = db.query(EventTelemetry).delete(synchronize_session=False)
    deleted_events = db.query(Event).delete(synchronize_session=False)
    db.commit()
    return {
        "status": "success",
        "message": "Event logs cleared",
        "data": {
            "deleted_events": deleted_events,
            "deleted_event_telemetry": deleted_telemetry,
        },
    }


@router.post("/settings/danger/clear-notifications")
def clear_notifications(payload: DangerActionRequest, db: Session = Depends(get_db)):
    _require_confirmation(payload)
    deleted_reads = db.query(NotificationRead).delete(synchronize_session=False)
    deleted_clears = db.query(NotificationClear).delete(synchronize_session=False)
    db.commit()
    return {
        "status": "success",
        "message": "Notifications cleared",
        "data": {
            "deleted_notification_reads": deleted_reads,
            "deleted_notification_clears": deleted_clears,
        },
    }


@router.post("/settings/danger/full-reset")
def full_reset(payload: DangerActionRequest, db: Session = Depends(get_db)):
    _require_confirmation(payload)

    deleted_telemetry = db.query(EventTelemetry).delete(synchronize_session=False)
    deleted_events = db.query(Event).delete(synchronize_session=False)
    deleted_alerts = db.query(Alert).delete(synchronize_session=False)
    deleted_reads = db.query(NotificationRead).delete(synchronize_session=False)
    deleted_clears = db.query(NotificationClear).delete(synchronize_session=False)
    deleted_settings = db.query(SystemSetting).delete(synchronize_session=False)
    db.commit()

    elasticsearch_deleted = None
    try:
        es_settings = get_elasticsearch_settings()
        client = get_client(es_settings)
        if client is not None:
            response = client.delete_by_query(
                index=es_settings.index_name,
                query={"match_all": {}},
                conflicts="proceed",
                refresh=True,
            )
            elasticsearch_deleted = int(response.get("deleted", 0))
    except Exception:
        # Keep SQLite reset successful even if Elasticsearch cleanup is unavailable.
        elasticsearch_deleted = None

    reset_security_runtime_state()

    return {
        "status": "success",
        "message": "Full reset completed",
        "data": {
            "deleted_events": deleted_events,
            "deleted_event_telemetry": deleted_telemetry,
            "deleted_alerts": deleted_alerts,
            "deleted_notification_reads": deleted_reads,
            "deleted_notification_clears": deleted_clears,
            "deleted_settings": deleted_settings,
            "deleted_elasticsearch_docs": elasticsearch_deleted,
            "devices_preserved": True,
        },
    }
