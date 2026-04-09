from fastapi import APIRouter, Query

from app.services import search_events

router = APIRouter()


@router.get("/search/events")
def search_events_endpoint(
    q: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    event_type: str | None = Query(default=None),
    room_location: str | None = Query(default=None),
    source_device: str | None = Query(default=None),
    start_time: str | None = Query(default=None),
    end_time: str | None = Query(default=None),
    size: int = Query(default=50, ge=1, le=500),
) -> dict[str, object]:
    payload = search_events(
        q=q,
        severity=severity,
        event_type=event_type,
        room_location=room_location,
        source_device=source_device,
        start_time=start_time,
        end_time=end_time,
        size=size,
    )

    if payload.get("status") == "error":
        return {
            "status": "error",
            "message": payload.get("message", "Search unavailable"),
            "data": [],
            "total": 0,
            "index": None,
        }

    return payload
