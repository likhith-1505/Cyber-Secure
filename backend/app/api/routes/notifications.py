from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Alert, Device, NotificationClear, NotificationRead

router = APIRouter()


def _to_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _normalize_severity(value: str | None) -> str:
    normalized = (value or "").strip().lower()
    if normalized == "critical":
        return "Critical"
    if normalized == "high":
        return "High"
    if normalized in {"medium", "warning"}:
        return "Medium"
    return "Low"


def _iso_timestamp(value: datetime | None) -> str:
    timestamp = _to_utc(value)
    if timestamp is None:
        return datetime.now(timezone.utc).isoformat(timespec="seconds")
    return timestamp.isoformat(timespec="seconds")


def _build_alert_notifications(alerts: list[Alert]) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for alert in alerts:
        severity = _normalize_severity(alert.severity)
        rows.append(
            {
                "id": f"ALERT-{alert.alert_id}",
                "title": alert.title,
                "message": (
                    f"{severity} alert from {alert.source_device} at {alert.location} "
                    f"(status: {alert.status})."
                ),
                "severity": severity,
                "type": "alert",
                "timestamp": _iso_timestamp(alert.timestamp),
                "related_alert_id": alert.alert_id,
                "related_event_id": None,
            }
        )
    return rows


def _build_offline_device_notifications(devices: list[Device]) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for device in devices:
        status = (device.status or "").strip().lower()
        if status != "offline":
            continue

        rows.append(
            {
                "id": f"DEVICE-OFFLINE-{device.device_id}",
                "title": "Device reported offline",
                "message": f"{device.name} at {device.location} is currently offline.",
                "severity": "Medium",
                "type": "device_offline",
                "timestamp": _iso_timestamp(device.created_at),
                "related_alert_id": None,
                "related_event_id": None,
            }
        )
    return rows


def _notification_sort_key(item: dict[str, object]) -> tuple[bool, str]:
    value = str(item.get("timestamp") or "")
    return (not bool(value), value)


def _collect_current_notifications(db: Session) -> list[dict[str, object]]:
    alerts = db.query(Alert).order_by(Alert.timestamp.desc(), Alert.id.desc()).limit(500).all()
    devices = db.query(Device).all()

    notifications = []
    notifications.extend(_build_alert_notifications(alerts))
    notifications.extend(_build_offline_device_notifications(devices))

    deduped: dict[str, dict[str, object]] = {}
    for item in notifications:
        deduped[str(item["id"])] = item

    combined = list(deduped.values())
    combined.sort(key=_notification_sort_key, reverse=True)
    return combined


def _upsert_read_state(db: Session, notification_id: str, read_at: datetime) -> None:
    existing = (
        db.query(NotificationRead)
        .filter(NotificationRead.notification_id == notification_id)
        .first()
    )

    if existing is None:
        db.add(
            NotificationRead(
                notification_id=notification_id,
                read=True,
                read_at=read_at,
            )
        )
        return

    existing.read = True
    existing.read_at = read_at


@router.get("/notifications")
def get_notifications(
    limit: int = Query(default=30, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    read_rows = db.query(NotificationRead).all()
    clear_rows = db.query(NotificationClear).all()

    read_map = {row.notification_id: bool(row.read) for row in read_rows}
    cleared_ids = {row.notification_id for row in clear_rows}

    combined = _collect_current_notifications(db)
    active = [item for item in combined if str(item.get("id")) not in cleared_ids]

    unread_count = sum(
        1 for item in active if not read_map.get(str(item.get("id")), False)
    )

    data = []
    for item in active[:limit]:
        data.append(
            {
                **item,
                "read": read_map.get(str(item["id"]), False),
            }
        )

    return {
        "status": "success",
        "total": len(active),
        "unread": unread_count,
        "data": data,
    }


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    normalized_id = (notification_id or "").strip()
    if not normalized_id:
        raise HTTPException(status_code=400, detail="Invalid notification id")

    now = datetime.now(timezone.utc)
    _upsert_read_state(db, normalized_id, now)

    db.commit()

    return {
        "status": "success",
        "data": {
            "id": normalized_id,
            "read": True,
        },
    }


@router.patch("/notifications/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
) -> dict[str, object]:
    clear_rows = db.query(NotificationClear).all()
    cleared_ids = {row.notification_id for row in clear_rows}

    active_notifications = [
        item
        for item in _collect_current_notifications(db)
        if str(item.get("id")) not in cleared_ids
    ]

    now = datetime.now(timezone.utc)
    for item in active_notifications:
        _upsert_read_state(db, str(item["id"]), now)

    db.commit()

    return {
        "status": "success",
        "data": {
            "marked_count": len(active_notifications),
        },
    }


@router.delete("/notifications/clear-all")
def clear_all_notifications(
    db: Session = Depends(get_db),
) -> dict[str, object]:
    active_ids = [str(item["id"]) for item in _collect_current_notifications(db)]
    if not active_ids:
        return {
            "status": "success",
            "data": {
                "cleared_count": 0,
            },
        }

    existing_rows = (
        db.query(NotificationClear)
        .filter(NotificationClear.notification_id.in_(active_ids))
        .all()
    )
    existing_ids = {row.notification_id for row in existing_rows}

    now = datetime.now(timezone.utc)
    for notification_id in active_ids:
        if notification_id in existing_ids:
            continue
        db.add(
            NotificationClear(
                notification_id=notification_id,
                cleared_at=now,
            )
        )

    db.commit()

    return {
        "status": "success",
        "data": {
            "cleared_count": len(active_ids),
        },
    }
