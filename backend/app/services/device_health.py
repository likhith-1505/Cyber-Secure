from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models import Device

ONLINE_MAX_AGE_SECONDS = 30
UNSTABLE_MAX_AGE_SECONDS = 90


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def parse_last_seen(value: str | datetime | None) -> datetime | None:
    if value is None:
        return None

    if isinstance(value, datetime):
        return _to_utc(value)

    raw = str(value).strip()
    if not raw:
        return None

    # Accept Z-formatted and offset timestamps.
    normalized = raw.replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError:
        return None

    return _to_utc(parsed)


def compute_health_status(last_seen: datetime | None, *, now: datetime | None = None) -> str:
    seen_at = _to_utc(last_seen)
    if seen_at is None:
        return "offline"

    current = _to_utc(now) or datetime.now(timezone.utc)
    age_seconds = max(0, int((current - seen_at).total_seconds()))

    if age_seconds < ONLINE_MAX_AGE_SECONDS:
        return "online"
    if age_seconds <= UNSTABLE_MAX_AGE_SECONDS:
        return "unstable"
    return "offline"


def status_label(status: str) -> str:
    normalized = (status or "").strip().lower()
    if normalized == "online":
        return "Online"
    if normalized == "unstable":
        return "Unstable"
    return "Offline"


def update_device_heartbeat(
    device: Device,
    *,
    seen_at: datetime,
    battery_level: int | None,
    signal_strength: int | None,
) -> None:
    timestamp = _to_utc(seen_at) or datetime.now(timezone.utc)
    device.last_seen = timestamp.isoformat(timespec="seconds")

    # Event received now means device heartbeat is fresh.
    health_status = compute_health_status(timestamp, now=timestamp)
    device.status = status_label(health_status)

    if battery_level is not None:
        device.battery = int(max(0, min(100, battery_level)))
    if signal_strength is not None:
        device.signal = int(max(0, min(100, signal_strength)))

    # Keep existing numeric health field meaningful for legacy UI consumers.
    if health_status == "online":
        device.health = max(90, int(device.health or 95))
    elif health_status == "unstable":
        device.health = min(75, int(device.health or 70))
    else:
        device.health = min(40, int(device.health or 40))


def reconcile_device_health(db: Session) -> None:
    now = datetime.now(timezone.utc)
    devices = db.query(Device).all()

    changed = False
    for device in devices:
        seen_at = parse_last_seen(device.last_seen)
        health_status = compute_health_status(seen_at, now=now)
        target_status = status_label(health_status)

        if (device.status or "") != target_status:
            device.status = target_status
            changed = True

        if health_status == "online":
            target_health = max(90, int(device.health or 95))
        elif health_status == "unstable":
            target_health = min(75, int(device.health or 70))
        else:
            target_health = min(40, int(device.health or 40))

        if device.health != target_health:
            device.health = target_health
            changed = True

    if changed:
        db.commit()
