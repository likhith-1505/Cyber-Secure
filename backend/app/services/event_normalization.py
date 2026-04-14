import re


_ALIAS_TO_CANONICAL = {
    "unknown_device_attempt": "unknown_device_attempt",
    "unknown_device": "unknown_device_attempt",
    "unknown_device_detected": "unknown_device_attempt",
    "unauthorized_device": "unknown_device_attempt",
    "unauthorized_device_attempt": "unknown_device_attempt",
    "unauthorized_handshake": "unknown_device_attempt",
    "rogue_device_attempt": "unknown_device_attempt",
    "repeated_auth_failure": "repeated_auth_failure",
    "device_quarantined": "device_quarantined",
    "motion_detected": "motion_detected",
    "motion": "motion_detected",
    "pir_motion": "motion_detected",
    "pir_triggered": "motion_detected",
    "camera_human_detected": "camera_human_detected",
    "human_detected": "camera_human_detected",
    "person_detected": "camera_human_detected",
    "camera_person_detected": "camera_human_detected",
    "lock_access_denied": "lock_access_denied",
    "access_denied": "lock_access_denied",
    "door_access_denied": "lock_access_denied",
    "login_failed": "lock_access_denied",
    "window_glass_break": "window_glass_break",
    "window_glass_break_detected": "window_glass_break",
    "glass_break": "window_glass_break",
    "glass_break_detected": "window_glass_break",
}


def normalize_event_type(value: str | None) -> str:
    raw = (value or "").strip().lower()
    if not raw:
        return "unknown_event"

    normalized = re.sub(r"[^a-z0-9]+", "_", raw).strip("_")
    normalized = re.sub(r"_+", "_", normalized)
    if not normalized:
        return "unknown_event"

    return _ALIAS_TO_CANONICAL.get(normalized, normalized)