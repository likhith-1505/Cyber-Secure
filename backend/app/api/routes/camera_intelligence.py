from fastapi import APIRouter, HTTPException

from app.schemas.camera_intelligence import CameraInferenceRequest, CameraInferenceResult
from app.services.camera_intelligence import infer_image

router = APIRouter()


@router.post("/camera/intelligence/infer", response_model=CameraInferenceResult)
def infer_camera_image(payload: CameraInferenceRequest) -> CameraInferenceResult:
    try:
        return infer_image(payload.image_path, payload.confidence_threshold)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Camera inference failed: {exc}") from exc
