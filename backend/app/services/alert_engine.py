from uuid import uuid4
import re

from sqlalchemy.orm import Session

from app.models import Alert, Device, Event
from app.services.event_normalization import normalize_event_type

SENSITIVE_LOCATIONS = {"front door", "garage"}
CAMERA_CRITICAL_LOCATIONS = {"front door", "backyard"}
PIPELINE_WARNING_STATUSES = {"failed", "delayed"}


def _normalize_location(value: str | None) -> str:
    raw = (value or "").strip().lower()
    normalized = re.sub(r"[^a-z0-9]+", " ", raw).strip()
    return re.sub(r"\s+", " ", normalized)


def _normalize_hint(value: str | None) -> str:
    return normalize_event_type(value).replace("_", " ").strip()


def _telemetry_hint(telemetry: dict[str, object] | None, key: str) -> str:
    if not telemetry:
        return ""
    value = telemetry.get(key)
    return _normalize_hint(str(value)) if value is not None else ""


def _is_trusted_camera_device(db: Session, event: Event, telemetry: dict[str, object] | None) -> bool:
    if not telemetry:
        return False

    lookup_device: Device | None = None

    telemetry_device_id = telemetry.get("device_id")
    if telemetry_device_id:
        lookup_device = db.query(Device).filter(Device.device_id == str(telemetry_device_id)).first()

    if lookup_device is None and event.source:
        lookup_device = db.query(Device).filter(Device.name == event.source).first()

    if lookup_device is None:
        return False

    device_type = (lookup_device.type or "").strip().lower()
    return bool(lookup_device.is_trusted and lookup_device.is_active and "camera" in device_type)


def _build_alert(
    event: Event,
    title: str,
    severity: str,
    status: str = "Open",
) -> Alert:
    return Alert(
        alert_id=f"ALT-{uuid4().hex[:8].upper()}",
        title=title,
        severity=severity,
        source_device=event.source,
        source_type=event.source_type,
        timestamp=event.timestamp,
        location=event.location,
        status=status,
    )


def generate_alerts_for_event(
    db: Session,
    event: Event,
    telemetry: dict[str, object] | None = None,
) -> list[Alert]:
    generated: list[Alert] = []

    event_type = normalize_event_type(event.event_type)
    location = _normalize_location(event.location)
    pipeline_status = (event.pipeline_status or "").lower().strip()
    source_type_hint = _telemetry_hint(telemetry, "source_type") or _normalize_hint(event.source_type)
    sensor_type_hint = _telemetry_hint(telemetry, "sensor_type")
    event_severity = (event.severity or "").strip().lower()
    is_trusted_camera = _is_trusted_camera_device(db, event, telemetry)

    if event_type == "unknown_device_attempt":
        generated.append(
            _build_alert(
                event,
                title="Unknown device communication attempt detected",
                severity="Critical",
                status="Investigating",
            )
        )

    if event_type == "repeated_auth_failure":
        generated.append(
            _build_alert(
                event,
                title="Repeated authentication failures detected",
                severity="Warning",
                status="Investigating",
            )
        )

    if event_type == "device_quarantined":
        generated.append(
            _build_alert(
                event,
                title="Device temporarily quarantined after auth failures",
                severity="Critical",
                status="Investigating",
            )
        )

    if event_type == "lock_access_denied":
        generated.append(
            _build_alert(
                event,
                title="Repeated denied lock access event",
                severity="Warning",
            )
        )

    if event_type == "motion_detected" and location in SENSITIVE_LOCATIONS and (
        not source_type_hint
        or "sensor" in source_type_hint
        or "pir" in sensor_type_hint
        or "motion" in sensor_type_hint
    ):
        generated.append(
            _build_alert(
                event,
                title=f"Motion detected in sensitive zone: {event.location}",
                severity="Warning",
            )
        )

    if (
        event_type == "camera_human_detected"
        and (
            location in CAMERA_CRITICAL_LOCATIONS
            or (is_trusted_camera and event_severity in {"high", "critical"})
        )
    ):
        generated.append(
            _build_alert(
                event,
                title=f"Human presence detected by camera at {event.location}",
                severity="Critical",
                status="Investigating",
            )
        )

    if pipeline_status in PIPELINE_WARNING_STATUSES:
        generated.append(
            _build_alert(
                event,
                title=f"Pipeline status degraded: {event.pipeline_status}",
                severity="Warning",
            )
        )

    # Avoid duplicate noisy alerts for a single event insert.
    deduped: list[Alert] = []
    seen_keys: set[tuple[str, str, str]] = set()
    for alert in generated:
        key = (alert.title, alert.severity, alert.status)
        if key not in seen_keys:
            seen_keys.add(key)
            deduped.append(alert)

    for alert in deduped:
        db.add(alert)

    return deduped
