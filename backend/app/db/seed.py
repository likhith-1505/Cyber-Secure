import argparse
from datetime import datetime

from sqlalchemy.orm import Session

from app.db.init_db import init_db
from app.db.session import SessionLocal
from app.mock_data.data import MOCK_ALERTS, MOCK_DEVICES, MOCK_LOGS
from app.models import Alert, Device, Event


def seed_db(db: Session, force: bool = False) -> None:
    has_data = (
        db.query(Device).count() > 0
        or db.query(Alert).count() > 0
        or db.query(Event).count() > 0
    )

    if has_data and not force:
        return

    if force:
        db.query(Event).delete()
        db.query(Alert).delete()
        db.query(Device).delete()
        db.commit()

    for item in MOCK_DEVICES:
        db.add(
            Device(
                device_id=item["id"],
                name=item["name"],
                type=item["type"],
                location=item["location"],
                status=item["status"],
                last_seen=item["last_seen"],
                security_state=item["security_state"],
                telemetry_state=item["telemetry_state"],
                battery=item["battery"],
                signal=item["signal"],
                health=item["health"],
            )
        )

    for item in MOCK_ALERTS:
        db.add(
            Alert(
                alert_id=item["id"],
                title=item["title"],
                severity=item["severity"],
                source_device=item["source_device"],
                source_type=item["source_type"],
                timestamp=datetime.strptime(item["timestamp"], "%Y-%m-%d %H:%M:%S"),
                location=item["location"],
                status=item["status"],
            )
        )

    for item in MOCK_LOGS:
        db.add(
            Event(
                event_id=item["id"],
                event_type=item["event_type"],
                source=item["source"],
                source_type=item["source_type"],
                timestamp=datetime.fromisoformat(item["timestamp"]),
                severity=item["severity"],
                action_taken=item["action_taken"],
                location=item["location"],
                pipeline_status=item["pipeline_status"],
            )
        )

    db.commit()


def run_seed(force: bool = False) -> None:
    init_db()
    db = SessionLocal()
    try:
        seed_db(db, force=force)
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed SQLite database with sample data")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Clear existing records and re-seed",
    )
    args = parser.parse_args()
    run_seed(force=args.force)
