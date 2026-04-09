from uuid import uuid4

from sqlalchemy.orm import Session

from app.models import Alert, Event
from app.services.event_normalization import normalize_event_type

SENSITIVE_LOCATIONS = {"front door", "garage"}
CAMERA_CRITICAL_LOCATIONS = {"front door", "backyard"}
PIPELINE_WARNING_STATUSES = {"failed", "delayed"}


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


def generate_alerts_for_event(db: Session, event: Event) -> list[Alert]:
    generated: list[Alert] = []

    event_type = normalize_event_type(event.event_type)
    location = (event.location or "").lower().strip()
    pipeline_status = (event.pipeline_status or "").lower().strip()

    if event_type == "unknown_device_attempt":
        generated.append(
            _build_alert(
                event,
                title="Unknown device communication attempt detected",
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

    if event_type == "motion_detected" and location in SENSITIVE_LOCATIONS:
        generated.append(
            _build_alert(
                event,
                title=f"Motion detected in sensitive zone: {event.location}",
                severity="Warning",
            )
        )

    if event_type == "camera_human_detected" and location in CAMERA_CRITICAL_LOCATIONS:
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

    created_alerts: list[Alert] = []
    for alert in deduped:
        existing = (
            db.query(Alert)
            .filter(
                Alert.title == alert.title,
                Alert.source_device == alert.source_device,
                Alert.location == alert.location,
                Alert.timestamp == alert.timestamp,
            )
            .first()
        )
        if existing is None:
            db.add(alert)
            created_alerts.append(alert)

    return created_alerts
