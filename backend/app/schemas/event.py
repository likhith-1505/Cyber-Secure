from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class EventCreate(BaseModel):
    # Existing and hardware payloads both map to this contract.
    event_type: str = Field(..., min_length=2, max_length=64)
    source_device: str | None = Field(default=None, min_length=2, max_length=120)
    device_id: str | None = Field(default=None, min_length=2, max_length=64)
    device_name: str | None = Field(default=None, min_length=2, max_length=120)
    source_type: str | None = Field(default=None, min_length=2, max_length=64)
    sensor_type: str | None = Field(default=None, min_length=2, max_length=64)
    timestamp: datetime | None = None
    severity: Literal["Low", "Medium", "High", "Critical"]
    action_taken: str | None = Field(default=None, min_length=2, max_length=255)
    room_location: str = Field(..., min_length=2, max_length=120)
    battery_level: int | None = Field(default=None, ge=0, le=100)
    signal_strength: int | None = Field(default=None, ge=0, le=100)
    network_status: Literal["online", "offline", "unstable"] | None = None
    image_url: str | None = Field(default=None, max_length=500)
    capture_reference: str | None = Field(default=None, max_length=255)
    annotated_image_path: str | None = Field(default=None, max_length=500)
    detection_details: list[dict[str, object]] | None = None
    highest_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    api_key: str | None = Field(default=None, min_length=8, max_length=128)
    pipeline_status: str | None = None
