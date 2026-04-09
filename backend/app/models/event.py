from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class Event(Base):
    __tablename__ = "events"

    id = mapped_column(Integer, primary_key=True, index=True)
    event_id = mapped_column(String(64), unique=True, index=True, nullable=False)
    event_type = mapped_column(String(64), nullable=False)
    source = mapped_column(String(120), nullable=False)
    source_type = mapped_column(String(64), nullable=False)
    timestamp = mapped_column(DateTime(timezone=True), nullable=False)
    severity = mapped_column(String(32), nullable=False)
    action_taken = mapped_column(String(255), nullable=False)
    location = mapped_column(String(120), nullable=False)
    pipeline_status = mapped_column(String(32), nullable=False)
    created_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
