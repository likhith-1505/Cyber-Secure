from pydantic import BaseModel, Field


class CameraInferenceRequest(BaseModel):
    image_path: str = Field(..., min_length=1, max_length=1024)
    confidence_threshold: float = Field(default=0.35, ge=0.05, le=0.95)


class CameraInferenceResult(BaseModel):
    image_path: str
    detections: list[dict[str, object]]
    backend_event_types: list[str]
    event_payload: dict[str, object] | None
    annotated_image_path: str | None
    detection_count: int
    highest_confidence: float | None


class CameraForwardContext(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    device_name: str = Field(..., min_length=2, max_length=120)
    api_key: str = Field(..., min_length=8, max_length=128)
    source_device: str | None = Field(default=None, min_length=2, max_length=120)
    room_location: str | None = Field(default=None, min_length=2, max_length=120)


class CameraInferenceForwardRequest(CameraInferenceRequest):
    forward_context: CameraForwardContext | None = None


class CameraInferenceForwardResult(BaseModel):
    inference: CameraInferenceResult
    forwarded: bool
    forward_result: dict[str, object] | None
    message: str
