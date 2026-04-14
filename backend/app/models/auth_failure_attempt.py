from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class AuthFailureAttempt(Base):
    __tablename__ = "auth_failure_attempts"

    id = mapped_column(Integer, primary_key=True, index=True)
    source_identifier = mapped_column(String(128), index=True, nullable=False)
    device_id = mapped_column(String(64), nullable=True)
    source_device = mapped_column(String(120), nullable=True)
    reason = mapped_column(String(64), nullable=False)
    failure_count = mapped_column(Integer, nullable=False, default=1)
    quarantined = mapped_column(Boolean, nullable=False, default=False)
    created_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )