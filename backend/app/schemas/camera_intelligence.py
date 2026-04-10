from pydantic import BaseModel, Field


class CameraInferenceRequest(BaseModel):
    image_path: str = Field(..., min_length=1, max_length=1024)
    confidence_threshold: float = Field(default=0.35, ge=0.05, le=0.95)


class CameraInferenceResult(BaseModel):
    image_path: str
    detections: list[dict[str, object]]
    backend_event_types: list[str]
    event_payload: dict[str, object] | None
