from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class EventCreate(BaseModel):
    event_type: str = Field(..., min_length=2, max_length=64)
    source_device: str | None = Field(default=None, min_length=2, max_length=120)
    device_id: str | None = Field(default=None, min_length=2, max_length=64)
    device_name: str | None = Field(default=None, min_length=2, max_length=120)
    timestamp: datetime | None = None
    severity: Literal["Low", "Medium", "High", "Critical"]
    action_taken: str = Field(..., min_length=2, max_length=255)
    room_location: str = Field(..., min_length=2, max_length=120)
    pipeline_status: str | None = None
