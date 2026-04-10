from sqlalchemy import inspect, text

from app.db.base import Base
from app.db.session import engine

# Import models so SQLAlchemy metadata is populated before create_all.
from app.models import Alert, Device, Event, EventTelemetry, SystemSetting  # noqa: F401


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    _ensure_device_auth_columns()


def _ensure_device_auth_columns() -> None:
    """Add auth-related device columns for older SQLite databases."""
    inspector = inspect(engine)
    if not inspector.has_table("devices"):
        return

    existing_columns = {column["name"] for column in inspector.get_columns("devices")}

    with engine.begin() as connection:
        if "api_key" not in existing_columns:
            connection.execute(text("ALTER TABLE devices ADD COLUMN api_key VARCHAR(128)"))
        if "is_trusted" not in existing_columns:
            connection.execute(
                text("ALTER TABLE devices ADD COLUMN is_trusted BOOLEAN NOT NULL DEFAULT 0")
            )
        if "is_active" not in existing_columns:
            connection.execute(
                text("ALTER TABLE devices ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1")
            )

        connection.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS ix_devices_api_key ON devices (api_key)")
        )
