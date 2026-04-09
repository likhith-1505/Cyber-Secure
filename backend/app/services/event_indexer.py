import logging
from datetime import datetime, timezone

from elasticsearch import Elasticsearch

from app.core import ElasticsearchSettings, get_elasticsearch_settings
from app.models import Event

logger = logging.getLogger(__name__)

_client: Elasticsearch | None = None
_client_cache_key: tuple[str, str | None, str | None] | None = None


def _to_iso8601(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat(timespec="seconds")


def _build_client(settings: ElasticsearchSettings) -> Elasticsearch | None:
    if not settings.url:
        return None

    kwargs: dict[str, object] = {
        "hosts": [settings.url],
        "request_timeout": 5,
    }

    if settings.username and settings.password:
        kwargs["basic_auth"] = (settings.username, settings.password)

    # Local dev setup usually uses self-signed certs.
    if settings.url.lower().startswith("https://"):
        kwargs["verify_certs"] = False
        kwargs["ssl_show_warn"] = False

    return Elasticsearch(**kwargs)


def _get_client(settings: ElasticsearchSettings) -> Elasticsearch | None:
    global _client
    global _client_cache_key

    cache_key = (settings.url, settings.username, settings.password)
    if _client is not None and _client_cache_key == cache_key:
        return _client

    _client = _build_client(settings)
    _client_cache_key = cache_key
    return _client


def build_event_document(event: Event) -> dict[str, str | int | None]:
    return {
        "event_id": event.event_id,
        "event_type": event.event_type,
        "source_device": event.source,
        "severity": event.severity,
        "room_location": event.location,
        "action_taken": event.action_taken,
        "pipeline_status": event.pipeline_status,
        "timestamp": _to_iso8601(event.timestamp),
        "created_at": _to_iso8601(event.created_at),
        "source_type": event.source_type,
        "database_id": event.id,
    }


def index_event_to_elasticsearch(event: Event) -> bool:
    settings = get_elasticsearch_settings()
    client = _get_client(settings)

    if client is None:
        logger.debug("Skipping Elasticsearch indexing because ELASTICSEARCH_URL is not set")
        return False

    document = build_event_document(event)

    try:
        response = client.index(index=settings.index_name, document=document)
        result = str(response.get("result", "")).lower()
        return result in {"created", "updated"}
    except Exception as exc:  # noqa: BLE001
        logger.exception(
            "Failed to index event %s into Elasticsearch index %s: %s",
            event.event_id,
            settings.index_name,
            exc,
        )
        return False