from __future__ import annotations

import logging
from collections import defaultdict, deque
from threading import Lock
from time import time

from fastapi import HTTPException, Request

logger = logging.getLogger(__name__)

EVENTS_LIMIT = (90, 60)
INFER_FORWARD_LIMIT = (30, 60)
AUTH_FAILURE_LIMIT = 5
AUTH_FAILURE_WINDOW_SECONDS = 180
QUARANTINE_SECONDS = 300

_rate_limit_windows: dict[str, deque[float]] = defaultdict(deque)
_auth_failures: dict[str, deque[float]] = defaultdict(deque)
_quarantine_until: dict[str, float] = {}
_lock = Lock()


def _trim_window(queue: deque[float], now: float, window_seconds: int) -> None:
    while queue and now - queue[0] > window_seconds:
        queue.popleft()


def _clean_quarantine(now: float) -> None:
    expired = [key for key, until in _quarantine_until.items() if until <= now]
    for key in expired:
        _quarantine_until.pop(key, None)


def get_client_ip(request: Request | None) -> str:
    if request is None or request.client is None:
        return "unknown-client"
    return request.client.host or "unknown-client"


def enforce_rate_limit(request: Request | None, endpoint_name: str, limit: int, window_seconds: int) -> None:
    now = time()
    key = f"{endpoint_name}:{get_client_ip(request)}"

    with _lock:
        queue = _rate_limit_windows[key]
        _trim_window(queue, now, window_seconds)
        if len(queue) >= limit:
            retry_after = max(1, int(window_seconds - (now - queue[0])))
            logger.warning(
                "Rate limit exceeded endpoint=%s client=%s limit=%s/%ss",
                endpoint_name,
                get_client_ip(request),
                limit,
                window_seconds,
            )
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded for {endpoint_name}. Retry in {retry_after}s",
                headers={"Retry-After": str(retry_after)},
            )

        queue.append(now)


def is_quarantined(identifier: str | None) -> tuple[bool, int]:
    if not identifier:
        return False, 0

    now = time()
    with _lock:
        _clean_quarantine(now)
        until = _quarantine_until.get(identifier)
        if not until:
            return False, 0
        return True, max(1, int(until - now))


def record_auth_failure(identifier: str, reason: str, auto_block_enabled: bool = True) -> dict[str, object]:
    now = time()
    with _lock:
        failures = _auth_failures[identifier]
        _trim_window(failures, now, AUTH_FAILURE_WINDOW_SECONDS)
        failures.append(now)
        failure_count = len(failures)

        quarantined = False
        if auto_block_enabled and failure_count >= AUTH_FAILURE_LIMIT:
            _quarantine_until[identifier] = now + QUARANTINE_SECONDS
            quarantined = True

    logger.warning(
        "Auth failure tracked identifier=%s reason=%s failures=%s quarantined=%s mapped_event_type=unknown_device_attempt",
        identifier,
        reason,
        failure_count,
        quarantined,
    )

    return {
        "failure_count": failure_count,
        "quarantined": quarantined,
        "mapped_event_type": "unknown_device_attempt",
    }


def record_auth_success(identifier: str | None) -> None:
    if not identifier:
        return
    with _lock:
        _auth_failures.pop(identifier, None)
        _quarantine_until.pop(identifier, None)


def get_quarantine_snapshot() -> list[dict[str, object]]:
    now = time()
    with _lock:
        _clean_quarantine(now)
        snapshot: list[dict[str, object]] = []
        for identifier, until in _quarantine_until.items():
            snapshot.append(
                {
                    "identifier": identifier,
                    "seconds_remaining": max(1, int(until - now)),
                }
            )

    snapshot.sort(key=lambda item: int(item["seconds_remaining"]), reverse=True)
    return snapshot


def reset_security_runtime_state() -> None:
    with _lock:
        _rate_limit_windows.clear()
        _auth_failures.clear()
        _quarantine_until.clear()
