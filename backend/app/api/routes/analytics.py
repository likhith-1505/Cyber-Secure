from fastapi import APIRouter, Query

from app.mock_data.data import MOCK_ANALYTICS
from app.services import elasticsearch_summary, recent_events

router = APIRouter()


@router.get("/analytics")
def get_analytics():
    return {
        "status": "success",
        "data": MOCK_ANALYTICS,
    }


@router.get("/analytics/elasticsearch/summary")
def get_elasticsearch_summary() -> dict[str, object]:
    payload = elasticsearch_summary()
    if payload.get("status") == "error":
        return {
            "status": "error",
            "message": payload.get("message", "Elasticsearch summary unavailable"),
            "data": {
                "total_events": 0,
                "counts_by_severity": {},
                "counts_by_event_type": {},
                "counts_by_room_location": {},
                "latest_indexed_event_timestamp": None,
                "index": None,
            },
        }

    return payload


@router.get("/analytics/elasticsearch/recent")
def get_elasticsearch_recent(size: int = Query(default=20, ge=1, le=200)) -> dict[str, object]:
    payload = recent_events(size=size)
    if payload.get("status") == "error":
        return {
            "status": "error",
            "message": payload.get("message", "Recent events unavailable"),
            "data": [],
            "index": None,
        }

    return payload
