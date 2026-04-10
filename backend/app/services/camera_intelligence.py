from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from app.schemas.camera_intelligence import CameraInferenceResult

SUPPORTED_LABEL_MAP = {
    "person": "camera_human_detected",
    "cat": "camera_pet_detected",
    "dog": "camera_pet_detected",
}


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

          if mapped_event_type:
              backend_event_types.add(mapped_event_type)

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
              }
          )

    payload = build_event_payload(detections=detections, source_image=str(resolved_path))

    return CameraInferenceResult(
        image_path=str(resolved_path),
        detections=detections,
        backend_event_types=sorted(backend_event_types),
        event_payload=payload,
    )


def build_event_payload(detections: list[dict[str, object]], source_image: str) -> dict[str, object]:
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
        "capture_reference": source_image,
    }
