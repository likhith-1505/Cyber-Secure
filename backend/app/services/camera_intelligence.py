from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import cv2

from app.schemas.camera_intelligence import CameraInferenceResult

SUPPORTED_LABEL_MAP = {
    "person": "camera_human_detected",
    "cat": "camera_pet_detected",
    "dog": "camera_pet_detected",
}

OUTPUT_FOLDER = Path(__file__).resolve().parents[2] / "camera_intelligence_output"


def _save_annotated_image(results: list[object], source_path: Path) -> str | None:
    OUTPUT_FOLDER.mkdir(parents=True, exist_ok=True)
    if not results:
        return None

    plotted = results[0].plot()
    output_file = OUTPUT_FOLDER / f"{source_path.stem}_annotated.jpg"
    cv2.imwrite(str(output_file), plotted)
    return f"/camera-intelligence-output/{output_file.name}"


def _label_relevance(label: str) -> tuple[str, str]:
    lowered = label.strip().lower()
    if lowered == "person":
        return "security_relevant", "Person detected and treated as potential intruder"
    if lowered in {"cat", "dog"}:
        return "pet_non_intruder", "Pet detected; marked as non-intruder for demo classification"
    return "unmapped", "Object detected but not mapped to a security event type"


@lru_cache(maxsize=1)
def get_yolo_model():
    from ultralytics import YOLO

    return YOLO("yolov8n.pt")


def infer_image(image_path: str, confidence_threshold: float = 0.35) -> CameraInferenceResult:
    resolved_path = Path(image_path).expanduser().resolve()
    if not resolved_path.exists():
        raise FileNotFoundError(f"Image not found: {resolved_path}")

    model = get_yolo_model()
    results = model.predict(source=str(resolved_path), conf=confidence_threshold, verbose=False)

    detections: list[dict[str, object]] = []
    backend_event_types: set[str] = set()
    highest_confidence = 0.0

    for result in results:
        boxes = getattr(result, "boxes", None)
        names = getattr(result, "names", {}) or {}

        if boxes is None:
            continue

        for box in boxes:
            class_index = int(box.cls.item())
            label = str(names.get(class_index, class_index))
            confidence = float(box.conf.item())
            coordinates = box.xyxy.tolist()[0]
            mapped_event_type = SUPPORTED_LABEL_MAP.get(label)
            relevance, reason = _label_relevance(label)

            if mapped_event_type:
                backend_event_types.add(mapped_event_type)

            if confidence > highest_confidence:
                highest_confidence = confidence

            detections.append(
                {
                    "label": label,
                    "confidence": round(confidence, 4),
                    "box": {
                        "x1": round(float(coordinates[0]), 2),
                        "y1": round(float(coordinates[1]), 2),
                        "x2": round(float(coordinates[2]), 2),
                        "y2": round(float(coordinates[3]), 2),
                    },
                    "backend_event_type": mapped_event_type,
                    "classification": relevance,
                    "flag_reason": reason,
                }
            )

    annotated_image_path = _save_annotated_image(results=results, source_path=resolved_path)
    payload = build_event_payload(
        detections=detections,
        source_image=str(resolved_path),
        annotated_image_path=annotated_image_path,
        highest_confidence=round(highest_confidence, 4) if detections else None,
    )

    return CameraInferenceResult(
        image_path=str(resolved_path),
        detections=detections,
        backend_event_types=sorted(backend_event_types),
        event_payload=payload,
        annotated_image_path=annotated_image_path,
        detection_count=len(detections),
        highest_confidence=round(highest_confidence, 4) if detections else None,
    )


def build_event_payload(
    detections: list[dict[str, object]],
    source_image: str,
    annotated_image_path: str | None = None,
    highest_confidence: float | None = None,
) -> dict[str, object]:
    event_type = None
    detection_labels = [str(item.get("label", "")).lower() for item in detections]

    if any(label == "person" for label in detection_labels):
        event_type = "camera_human_detected"
    elif any(label in {"cat", "dog"} for label in detection_labels):
        event_type = "camera_pet_detected"

    if event_type is None:
        return None

    if event_type == "camera_human_detected":
        severity = "High"
        action_taken = "Person detected by pretrained camera intelligence model"
    else:
        severity = "Low"
        action_taken = "Pet detected by pretrained camera intelligence model"

    return {
        "event_type": event_type,
        "severity": severity,
        "source_device": "Camera Intelligence",
        "device_name": "Camera Intelligence",
        "source_type": "Camera",
        "sensor_type": "Vision",
        "room_location": "Unknown",
        "action_taken": action_taken,
        "image_url": source_image,
        "capture_reference": annotated_image_path or source_image,
        "annotated_image_path": annotated_image_path,
        "detection_details": detections,
        "highest_confidence": highest_confidence,
    }
