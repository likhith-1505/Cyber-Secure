from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class EventTelemetry(Base):
    __tablename__ = "event_telemetry"

    id = mapped_column(Integer, primary_key=True, index=True)
    event_id = mapped_column(String(64), ForeignKey("events.event_id"), unique=True, index=True, nullable=False)
    device_id = mapped_column(String(64), nullable=True)
    device_name = mapped_column(String(120), nullable=True)
    source_type = mapped_column(String(64), nullable=True)
    sensor_type = mapped_column(String(64), nullable=True)
    battery_level = mapped_column(Integer, nullable=True)
    signal_strength = mapped_column(Integer, nullable=True)
    network_status = mapped_column(String(32), nullable=True)
    image_url = mapped_column(String(500), nullable=True)
    capture_reference = mapped_column(String(255), nullable=True)
    annotated_image_path = mapped_column(String(500), nullable=True)
    detection_details = mapped_column(Text, nullable=True)
    highest_confidence = mapped_column(Float, nullable=True)
    created_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
