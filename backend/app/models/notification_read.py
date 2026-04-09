from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class NotificationRead(Base):
    __tablename__ = "notification_reads"

    id = mapped_column(Integer, primary_key=True, index=True)
    notification_id = mapped_column(String(128), unique=True, index=True, nullable=False)
    read = mapped_column(Boolean, nullable=False, default=True)
    read_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
