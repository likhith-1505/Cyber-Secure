from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.routes.events import create_event
from app.db.session import get_db
from app.schemas import EventCreate
from app.schemas.camera_intelligence import (
    CameraInferenceForwardRequest,
    CameraInferenceForwardResult,
    CameraInferenceRequest,
    CameraInferenceResult,
)
from app.services.camera_intelligence import infer_image
from app.services import INFER_FORWARD_LIMIT, enforce_rate_limit

router = APIRouter()


@router.get("/camera/intelligence/view")
def view_camera_image(image_path: str) -> FileResponse:
    resolved_path = Path(image_path).expanduser().resolve()
    if not resolved_path.exists() or not resolved_path.is_file():
        raise HTTPException(status_code=404, detail=f"Image not found: {resolved_path}")

    return FileResponse(path=str(resolved_path))


@router.post("/camera/intelligence/infer", response_model=CameraInferenceResult)
def infer_camera_image(payload: CameraInferenceRequest) -> CameraInferenceResult:
    try:
        return infer_image(payload.image_path, payload.confidence_threshold)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Camera inference failed: {exc}") from exc


@router.post("/camera/intelligence/infer-and-forward", response_model=CameraInferenceForwardResult)
def infer_and_forward_camera_image(
    payload: CameraInferenceForwardRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> CameraInferenceForwardResult:
    enforce_rate_limit(
        request=request,
        endpoint_name="camera_infer_forward",
        limit=INFER_FORWARD_LIMIT[0],
        window_seconds=INFER_FORWARD_LIMIT[1],
    )

    try:
        inference = infer_image(payload.image_path, payload.confidence_threshold)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Camera inference failed: {exc}") from exc

    if inference.event_payload is None:
        return CameraInferenceForwardResult(
            inference=inference,
            forwarded=False,
            forward_result=None,
            message="No forwardable event generated from detections",
        )

    if payload.forward_context is None:
        return CameraInferenceForwardResult(
            inference=inference,
            forwarded=False,
            forward_result=None,
            message="Event payload generated but forward_context missing",
        )

    context = payload.forward_context
    event_payload = dict(inference.event_payload)
    event_payload["device_id"] = context.device_id
    event_payload["device_name"] = context.device_name
    event_payload["source_device"] = context.source_device or context.device_name
    event_payload["api_key"] = context.api_key
    if context.room_location:
        event_payload["room_location"] = context.room_location

    event_result = create_event(EventCreate(**event_payload), request, db)
    return CameraInferenceForwardResult(
        inference=inference,
        forwarded=True,
        forward_result=event_result,
        message="Inference event forwarded to /api/events successfully",
    )
