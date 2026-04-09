from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class Device(Base):
    __tablename__ = "devices"

    id = mapped_column(Integer, primary_key=True, index=True)
    device_id = mapped_column(String(64), unique=True, index=True, nullable=False)
    name = mapped_column(String(120), nullable=False)
    type = mapped_column(String(64), nullable=False)
    location = mapped_column(String(120), nullable=False)
    status = mapped_column(String(32), nullable=False)
    last_seen = mapped_column(String(64), nullable=False)
    security_state = mapped_column(String(32), nullable=False)
    telemetry_state = mapped_column(String(32), nullable=False)
    battery = mapped_column(Integer, nullable=True)
    signal = mapped_column(Integer, nullable=False)
    health = mapped_column(Integer, nullable=False)
    created_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
