from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = mapped_column(Integer, primary_key=True, index=True)
    key = mapped_column(String(80), unique=True, index=True, nullable=False)
    value = mapped_column(String(255), nullable=False)
    updated_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )