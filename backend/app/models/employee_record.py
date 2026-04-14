from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import mapped_column
from sqlalchemy.sql import func

from app.db.base import Base


class EmployeeRecord(Base):
    __tablename__ = "employee_records"

    id = mapped_column(Integer, primary_key=True, index=True)
    record_id = mapped_column(String(32), unique=True, index=True, nullable=False)
    full_name = mapped_column(String(120), nullable=False)
    designation = mapped_column(String(120), nullable=False)
    department = mapped_column(String(120), nullable=False)
    badge_id = mapped_column(String(64), unique=True, index=True, nullable=False)
    status = mapped_column(String(32), nullable=False)
    reference_photo = mapped_column(String(500), nullable=True)
    notes = mapped_column(Text, nullable=True)
    created_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )