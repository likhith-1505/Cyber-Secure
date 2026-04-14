from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import EmployeeRecord

router = APIRouter()

VALID_STATUSES = {"authorized", "restricted", "watchlist"}

DEMO_EMPLOYEES = [
    {
        "full_name": "Aarav Mehta",
        "designation": "Security Operations Lead",
        "department": "Security",
        "badge_id": "EMP-SEC-1001",
        "status": "authorized",
        "reference_photo": "http://127.0.0.1:8000/api/camera/intelligence/view?image_path=/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/bus.jpg",
        "notes": "Primary night-shift responder and escalation approver.",
    },
    {
        "full_name": "Nisha Rao",
        "designation": "Facilities Technician",
        "department": "Operations",
        "badge_id": "EMP-OPS-2034",
        "status": "restricted",
        "reference_photo": "http://127.0.0.1:8000/api/camera/intelligence/view?image_path=/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/bus.jpg",
        "notes": "Restricted to daylight maintenance window access.",
    },
    {
        "full_name": "Unknown Contractor Profile",
        "designation": "Temporary Access",
        "department": "External",
        "badge_id": "EMP-EXT-9001",
        "status": "watchlist",
        "reference_photo": "http://127.0.0.1:8000/api/camera/intelligence/view?image_path=/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/bus.jpg",
        "notes": "Watchlist placeholder for manual analyst cross-checking.",
    },
]


class EmployeeCreateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    designation: str | None = Field(default=None, min_length=2, max_length=120)
    role: str | None = Field(default=None, min_length=2, max_length=120)
    department: str | None = Field(default=None, min_length=2, max_length=120)
    badge_id: str | None = Field(default=None, min_length=2, max_length=64)
    employee_id: str | None = Field(default=None, min_length=2, max_length=64)
    status: str | None = Field(default=None, min_length=2, max_length=32)
    reference_photo: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)


class EmployeeUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    designation: str | None = Field(default=None, min_length=2, max_length=120)
    role: str | None = Field(default=None, min_length=2, max_length=120)
    department: str | None = Field(default=None, min_length=2, max_length=120)
    badge_id: str | None = Field(default=None, min_length=2, max_length=64)
    employee_id: str | None = Field(default=None, min_length=2, max_length=64)
    status: str | None = Field(default=None, min_length=2, max_length=32)
    reference_photo: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)


def _validate_status(value: str) -> str:
    normalized = (value or "").strip().lower()
    if normalized not in VALID_STATUSES:
        raise HTTPException(
            status_code=422,
            detail="Status must be one of: authorized, restricted, watchlist",
        )
    return normalized


def _to_utc_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat(timespec="seconds")


def _serialize_employee(record: EmployeeRecord) -> dict[str, object]:
    return {
        "record_id": record.record_id,
        "full_name": record.full_name,
        "designation": record.designation,
        "department": record.department,
        "badge_id": record.badge_id,
        "status": record.status,
        "reference_photo": record.reference_photo,
        "notes": record.notes,
        "created_at": _to_utc_iso(record.created_at),
        "updated_at": _to_utc_iso(record.updated_at),
    }


def _require_text(value: str | None, field_name: str) -> str:
    normalized = (value or "").strip()
    if len(normalized) < 2:
        raise HTTPException(status_code=422, detail=f"{field_name} must be at least 2 characters")
    return normalized


def _resolve_designation(payload: EmployeeCreateRequest) -> str:
    return _require_text(payload.designation or payload.role, "designation")


def _resolve_badge_id(payload: EmployeeCreateRequest) -> str:
    return _require_text(payload.badge_id or payload.employee_id, "badge_id")


def _seed_demo_employees_if_empty(db: Session) -> None:
    existing = db.query(EmployeeRecord).count()
    if existing > 0:
        return

    for seed in DEMO_EMPLOYEES:
        db.add(
            EmployeeRecord(
                record_id=f"EMP-{uuid4().hex[:8].upper()}",
                full_name=seed["full_name"],
                designation=seed["designation"],
                department=seed["department"],
                badge_id=seed["badge_id"],
                status=seed["status"],
                reference_photo=seed["reference_photo"],
                notes=seed["notes"],
            )
        )

    db.commit()


@router.get("/employees")
def get_employees(db: Session = Depends(get_db)) -> dict[str, object]:
    _seed_demo_employees_if_empty(db)
    records = db.query(EmployeeRecord).order_by(EmployeeRecord.created_at.desc()).all()
    return {
        "status": "success",
        "data": [_serialize_employee(item) for item in records],
        "meta": {"total": len(records)},
    }


@router.post("/employees")
def create_employee(payload: EmployeeCreateRequest, db: Session = Depends(get_db)) -> dict[str, object]:
    full_name = _require_text(payload.full_name, "full_name")
    designation = _resolve_designation(payload)
    department = _require_text(payload.department, "department")
    badge_id = _resolve_badge_id(payload)
    status_value = _validate_status(payload.status or "")

    existing_badge = db.query(EmployeeRecord).filter(EmployeeRecord.badge_id == badge_id).first()
    if existing_badge is not None:
        raise HTTPException(status_code=409, detail=f"Badge ID already exists: {badge_id}")

    record = EmployeeRecord(
        record_id=f"EMP-{uuid4().hex[:8].upper()}",
        full_name=full_name,
        designation=designation,
        department=department,
        badge_id=badge_id,
        status=status_value,
        reference_photo=(payload.reference_photo or "").strip() or None,
        notes=(payload.notes or "").strip() or None,
    )

    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "status": "success",
        "message": "Employee record created",
        "data": _serialize_employee(record),
    }


@router.patch("/employees/{record_id}")
def update_employee(record_id: str, payload: EmployeeUpdateRequest, db: Session = Depends(get_db)) -> dict[str, object]:
    record = db.query(EmployeeRecord).filter(EmployeeRecord.record_id == record_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail=f"Employee record not found: {record_id}")

    if payload.full_name is not None:
        record.full_name = payload.full_name.strip()
    if payload.designation is not None:
        record.designation = payload.designation.strip()
    if payload.role is not None and payload.designation is None:
        record.designation = payload.role.strip()
    if payload.department is not None:
        record.department = payload.department.strip()
    if payload.badge_id is not None or payload.employee_id is not None:
        next_badge = (payload.badge_id or payload.employee_id or "").strip()
        if len(next_badge) < 2:
            raise HTTPException(status_code=422, detail="badge_id must be at least 2 characters")
        existing_badge = db.query(EmployeeRecord).filter(EmployeeRecord.badge_id == next_badge).first()
        if existing_badge is not None and existing_badge.record_id != record_id:
            raise HTTPException(status_code=409, detail=f"Badge ID already exists: {next_badge}")
        record.badge_id = next_badge
    if payload.status is not None:
        record.status = _validate_status(payload.status)
    if payload.reference_photo is not None:
        record.reference_photo = payload.reference_photo.strip() or None
    if payload.notes is not None:
        record.notes = payload.notes.strip() or None

    db.commit()
    db.refresh(record)

    return {
        "status": "success",
        "message": "Employee record updated",
        "data": _serialize_employee(record),
    }


@router.delete("/employees/{record_id}")
def delete_employee(record_id: str, db: Session = Depends(get_db)) -> dict[str, object]:
    record = db.query(EmployeeRecord).filter(EmployeeRecord.record_id == record_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail=f"Employee record not found: {record_id}")

    db.delete(record)
    db.commit()

    return {
        "status": "success",
        "message": "Employee record deleted",
        "data": {"record_id": record_id},
    }