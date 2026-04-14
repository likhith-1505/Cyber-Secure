from pathlib import Path
import json

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.routes.events import create_event
from app.db.session import get_db
from app.models import Event, EventTelemetry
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


def _is_camera_related_event(event: Event) -> bool:
    event_type = (event.event_type or "").strip().lower()
    source_type = (event.source_type or "").strip().lower()
    return event_type.startswith("camera_") or "camera" in source_type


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


@router.get("/camera/intelligence/latest-auto")
def latest_automatic_camera_result(db: Session = Depends(get_db)) -> dict[str, object]:
    events = db.query(Event).order_by(Event.created_at.desc(), Event.id.desc()).all()

    for event in events:
        if not _is_camera_related_event(event):
            continue

        telemetry = db.query(EventTelemetry).filter(EventTelemetry.event_id == event.event_id).first()
        if telemetry is None:
            continue

        if (
            telemetry.annotated_image_path is None
            and telemetry.detection_details is None
            and telemetry.highest_confidence is None
        ):
            continue

        detections = []
        if telemetry.detection_details:
            try:
                parsed = json.loads(telemetry.detection_details)
                if isinstance(parsed, list):
                    detections = parsed
            except json.JSONDecodeError:
                detections = []

        return {
            "status": "success",
            "data": {
                "event_id": event.event_id,
                "event_type": event.event_type,
                "timestamp": event.timestamp.isoformat(timespec="seconds") if event.timestamp else None,
                "source": event.source,
                "source_type": event.source_type,
                "location": event.location,
                "severity": event.severity,
                "action_taken": event.action_taken,
                "image_url": telemetry.image_url,
                "capture_reference": telemetry.capture_reference,
                "annotated_image_path": telemetry.annotated_image_path,
                "detection_details": detections,
                "detection_count": len(detections),
                "highest_confidence": telemetry.highest_confidence,
                "why_flagged": event.action_taken,
            },
        }

    return {
        "status": "success",
        "data": None,
        "message": "No automatic camera intelligence result available yet",
    }
