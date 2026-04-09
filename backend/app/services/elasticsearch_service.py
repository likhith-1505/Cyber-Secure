import logging
from collections.abc import Iterable, Mapping
from datetime import datetime, timezone
import json
import ssl
from time import sleep
from typing import Callable
from urllib import error as url_error
from urllib import request as url_request
from urllib.parse import urljoin

from elasticsearch import Elasticsearch

from app.core import ElasticsearchSettings, get_elasticsearch_settings

logger = logging.getLogger(__name__)

_client: Elasticsearch | None = None
_client_cache_key: tuple[str, str | None, str | None, bool, int, int] | None = None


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
        "request_timeout": settings.request_timeout,
        "retry_on_timeout": True,
        "max_retries": settings.max_retries,
    }

    if settings.username and settings.password:
        kwargs["basic_auth"] = (settings.username, settings.password)

    if settings.url.lower().startswith("https://"):
        kwargs["verify_certs"] = settings.verify_certs
        kwargs["ssl_show_warn"] = False

    return Elasticsearch(**kwargs)


def get_client(settings: ElasticsearchSettings | None = None) -> Elasticsearch | None:
    global _client
    global _client_cache_key

    cfg = settings or get_elasticsearch_settings()
    cache_key = (
        cfg.url,
        cfg.username,
        cfg.password,
        cfg.verify_certs,
        cfg.request_timeout,
        cfg.max_retries,
    )

    if _client is not None and _client_cache_key == cache_key:
        return _client

    _client = _build_client(cfg)
    _client_cache_key = cache_key
    return _client


def get_pipeline_info() -> dict[str, object]:
    settings = get_elasticsearch_settings()
    return {
        "elasticsearch_url": settings.url,
        "elasticsearch_index": settings.index_name,
        "kibana_url": settings.kibana_url,
        "kibana_verify_certs": settings.kibana_verify_certs,
    }


def _build_kibana_status_url(base_url: str) -> str:
    normalized = (base_url or "").strip()
    if not normalized:
        return ""
    if not normalized.endswith("/"):
        normalized = f"{normalized}/"
    return urljoin(normalized, "api/status")


def check_kibana_health(settings: ElasticsearchSettings | None = None) -> dict[str, object]:
    cfg = settings or get_elasticsearch_settings()

    status: dict[str, object] = {
        "configured": bool(cfg.kibana_url),
        "url": cfg.kibana_url,
        "status": "disconnected",
        "reachable": False,
        "http_status": None,
        "verify_certs": cfg.kibana_verify_certs,
        "error": None,
    }

    if not cfg.kibana_url:
        return status

    probe_url = _build_kibana_status_url(cfg.kibana_url)
    if not probe_url:
        status["status"] = "error"
        status["error"] = "Invalid KIBANA_URL"
        return status

    ssl_context = None
    if probe_url.lower().startswith("https://"):
        if cfg.kibana_verify_certs:
            ssl_context = ssl.create_default_context()
        else:
            ssl_context = ssl._create_unverified_context()  # noqa: SLF001

    request = url_request.Request(
        probe_url,
        method="GET",
        headers={"Accept": "application/json"},
    )

    try:
        with url_request.urlopen(  # noqa: S310
            request,
            timeout=cfg.kibana_request_timeout,
            context=ssl_context,
        ) as response:
            http_status = int(getattr(response, "status", 0) or 0)
            status["http_status"] = http_status

            payload = response.read().decode("utf-8", errors="ignore")
            parsed = json.loads(payload) if payload else {}
            version = parsed.get("version") if isinstance(parsed, dict) else None

            status["reachable"] = True
            if http_status == 200 and version is not None:
                status["status"] = "connected"
            else:
                status["status"] = "reachable"

    except url_error.HTTPError as exc:
        status["http_status"] = exc.code
        status["reachable"] = True
        if exc.code in {401, 403, 302, 303, 307, 308}:
            status["status"] = "reachable"
        else:
            status["status"] = "error"
            status["error"] = f"Kibana returned HTTP {exc.code}"
    except ssl.SSLCertVerificationError as exc:
        status["status"] = "configured_unverified"
        status["error"] = str(exc)
    except ssl.SSLError as exc:
        status["status"] = "error"
        status["error"] = str(exc)
    except url_error.URLError as exc:
        reason = getattr(exc, "reason", exc)
        if isinstance(reason, ssl.SSLCertVerificationError):
            status["status"] = "configured_unverified"
            status["error"] = str(reason)
        elif isinstance(reason, TimeoutError):
            status["status"] = "disconnected"
            status["error"] = "Kibana request timed out"
        else:
            status["status"] = "disconnected"
            status["error"] = str(reason)
    except Exception as exc:  # noqa: BLE001
        status["status"] = "error"
        status["error"] = str(exc)

    return status


def check_elasticsearch_health() -> dict[str, object]:
    settings = get_elasticsearch_settings()
    client = get_client(settings)
    kibana = check_kibana_health(settings)

    status = {
        "configured": bool(settings.url),
        "reachable": False,
        "healthy": False,
        "cluster_status": "unknown",
        "index_exists": False,
        "index_name": settings.index_name,
        "last_indexed_event_timestamp": None,
        "error": None,
        "kibana": kibana,
        "kibana_status": kibana.get("status", "disconnected"),
        "kibana_reachable": bool(kibana.get("reachable", False)),
        "kibana_url": kibana.get("url"),
    }

    if client is None:
        status["error"] = "ELASTICSEARCH_URL is not set"
        return status

    try:
        ping_ok = bool(client.ping())
        status["reachable"] = ping_ok

        cluster_health = client.cluster.health()
        status["cluster_status"] = str(cluster_health.get("status", "unknown"))
        status["healthy"] = ping_ok and status["cluster_status"] in {"green", "yellow"}

        status["index_exists"] = bool(client.indices.exists(index=settings.index_name))
        if status["index_exists"]:
            latest_response = client.search(
                index=settings.index_name,
                query={"match_all": {}},
                size=1,
                sort=[{"timestamp": {"order": "desc", "unmapped_type": "date"}}],
            )
            latest_payload = _response_to_dict(latest_response)
            latest_hits = latest_payload.get("hits", {}).get("hits", [])
            if latest_hits:
                first = latest_hits[0]
                if isinstance(first, dict):
                    source = first.get("_source", {})
                    if isinstance(source, dict):
                        status["last_indexed_event_timestamp"] = source.get("timestamp")
    except Exception as exc:  # noqa: BLE001
        status["error"] = str(exc)
        logger.warning("Elasticsearch health check failed: %s", exc)

    return status


def _execute_with_retry(
    operation_name: str,
    call: Callable[[], object],
    retries: int,
) -> tuple[bool, object | None, str | None]:
    for attempt in range(retries + 1):
        try:
            return True, call(), None
        except Exception as exc:  # noqa: BLE001
            if attempt >= retries:
                logger.exception("Elasticsearch %s failed after retries: %s", operation_name, exc)
                return False, None, str(exc)
            sleep(0.2 * (attempt + 1))
    return False, None, "unknown failure"


def _response_to_dict(response: object) -> dict[str, object]:
    if isinstance(response, dict):
        return response

    body = getattr(response, "body", None)
    if isinstance(body, dict):
        return body

    if isinstance(response, Mapping):
        return dict(response)

    try:
        return dict(response)  # type: ignore[arg-type]
    except Exception:  # noqa: BLE001
        return {}


def build_event_document(event, telemetry: dict[str, object] | None = None) -> dict[str, object]:
    document: dict[str, object] = {
        "event_id": event.event_id,
        "event_type": event.event_type,
        "severity": event.severity,
        "source_device": event.source,
        "source_type": event.source_type,
        "room_location": event.location,
        "action_taken": event.action_taken,
        "pipeline_status": event.pipeline_status,
        "timestamp": _to_iso8601(event.timestamp),
        "created_at": _to_iso8601(event.created_at),
        "database_id": event.id,
    }

    if telemetry:
        for key, value in telemetry.items():
            if value is not None:
                document[key] = value

    return document


def index_event_document(event, telemetry: dict[str, object] | None = None) -> dict[str, object]:
    settings = get_elasticsearch_settings()
    client = get_client(settings)

    if client is None:
        return {
            "indexed": False,
            "status": "skipped",
            "message": "ELASTICSEARCH_URL not configured",
            "index": settings.index_name,
        }

    document = build_event_document(event, telemetry=telemetry)

    ok, response, error = _execute_with_retry(
        "index operation",
        lambda: client.index(index=settings.index_name, document=document),
        settings.max_retries,
    )

    if not ok:
        return {
            "indexed": False,
            "status": "failed",
            "message": error or "indexing failed",
            "index": settings.index_name,
        }

    response_dict = _response_to_dict(response)
    result = str(response_dict.get("result", "")).lower()
    indexed = result in {"created", "updated"}
    return {
        "indexed": indexed,
        "status": "indexed" if indexed else "failed",
        "message": result or "unknown result",
        "index": settings.index_name,
    }


def _range_filter(start_time: str | None, end_time: str | None) -> dict[str, object] | None:
    if not start_time and not end_time:
        return None

    range_body: dict[str, object] = {}
    if start_time:
        range_body["gte"] = start_time
    if end_time:
        range_body["lte"] = end_time
    return {"range": {"timestamp": range_body}}


def search_events(
    q: str | None,
    severity: str | None,
    event_type: str | None,
    room_location: str | None,
    source_device: str | None,
    start_time: str | None,
    end_time: str | None,
    size: int,
) -> dict[str, object]:
    settings = get_elasticsearch_settings()
    client = get_client(settings)

    if client is None:
        return {
            "status": "error",
            "message": "Elasticsearch is not configured",
            "data": [],
            "total": 0,
        }

    must: list[dict[str, object]] = []
    filters: list[dict[str, object]] = []

    if q:
        must.append(
            {
                "multi_match": {
                    "query": q,
                    "fields": [
                        "event_id^2",
                        "event_type^2",
                        "source_device",
                        "source_type",
                        "room_location",
                        "action_taken",
                        "severity",
                    ],
                    "type": "best_fields",
                    "operator": "and",
                }
            }
        )

    if severity:
        filters.append({"term": {"severity.keyword": severity}})
    if event_type:
        filters.append({"term": {"event_type.keyword": event_type}})
    if room_location:
        filters.append({"term": {"room_location.keyword": room_location}})
    if source_device:
        filters.append({"term": {"source_device.keyword": source_device}})

    range_query = _range_filter(start_time, end_time)
    if range_query:
        filters.append(range_query)

    query: dict[str, object] = {"bool": {"must": must, "filter": filters}}
    if not must and not filters:
        query = {"match_all": {}}

    ok, response, error = _execute_with_retry(
        "search operation",
        lambda: client.search(
            index=settings.index_name,
            query=query,
            size=size,
            sort=[{"timestamp": {"order": "desc", "unmapped_type": "date"}}],
        ),
        settings.max_retries,
    )

    if not ok:
        return {
            "status": "error",
            "message": error or "search failed",
            "data": [],
            "total": 0,
        }

    response_dict = _response_to_dict(response)
    hits = response_dict.get("hits", {})
    rows = [
        {**item.get("_source", {}), "_id": item.get("_id")}
        for item in hits.get("hits", [])
        if isinstance(item, dict)
    ]

    total_obj = hits.get("total", 0)
    total = total_obj.get("value", 0) if isinstance(total_obj, dict) else int(total_obj)

    return {
        "status": "success",
        "message": "ok",
        "data": rows,
        "total": total,
        "index": settings.index_name,
    }


def _bucket_to_map(buckets: Iterable[dict[str, object]]) -> dict[str, int]:
    output: dict[str, int] = {}
    for bucket in buckets:
        key = str(bucket.get("key", "Unknown"))
        output[key] = int(bucket.get("doc_count", 0))
    return output


def elasticsearch_summary() -> dict[str, object]:
    settings = get_elasticsearch_settings()
    client = get_client(settings)

    if client is None:
        return {
            "status": "error",
            "message": "Elasticsearch is not configured",
            "data": None,
        }

    aggs = {
        "by_severity": {"terms": {"field": "severity.keyword", "size": 10}},
        "by_event_type": {"terms": {"field": "event_type.keyword", "size": 20}},
        "by_room_location": {"terms": {"field": "room_location.keyword", "size": 20}},
        "latest_timestamp": {"max": {"field": "timestamp"}},
    }

    ok, response, error = _execute_with_retry(
        "summary aggregation",
        lambda: client.search(index=settings.index_name, query={"match_all": {}}, size=0, aggs=aggs),
        settings.max_retries,
    )

    if not ok:
        return {
            "status": "error",
            "message": error or "summary failed",
            "data": None,
        }

    response_dict = _response_to_dict(response)
    hits = response_dict.get("hits", {})
    total_obj = hits.get("total", 0)
    total = total_obj.get("value", 0) if isinstance(total_obj, dict) else int(total_obj)

    aggs = response_dict.get("aggregations", {})
    latest_obj = aggs.get("latest_timestamp", {}) if isinstance(aggs, dict) else {}
    latest_value = latest_obj.get("value_as_string") if isinstance(latest_obj, dict) else None

    data = {
        "total_events": total,
        "counts_by_severity": _bucket_to_map(aggs.get("by_severity", {}).get("buckets", [])),
        "counts_by_event_type": _bucket_to_map(aggs.get("by_event_type", {}).get("buckets", [])),
        "counts_by_room_location": _bucket_to_map(aggs.get("by_room_location", {}).get("buckets", [])),
        "latest_indexed_event_timestamp": latest_value,
        "index": settings.index_name,
    }

    return {
        "status": "success",
        "message": "ok",
        "data": data,
    }


def recent_events(size: int) -> dict[str, object]:
    settings = get_elasticsearch_settings()
    client = get_client(settings)

    if client is None:
        return {
            "status": "error",
            "message": "Elasticsearch is not configured",
            "data": [],
        }

    ok, response, error = _execute_with_retry(
        "recent events search",
        lambda: client.search(
            index=settings.index_name,
            query={"match_all": {}},
            size=size,
            sort=[
                {"timestamp": {"order": "desc", "unmapped_type": "date"}},
                {"created_at": {"order": "desc", "unmapped_type": "date"}},
            ],
        ),
        settings.max_retries,
    )

    if not ok:
        return {
            "status": "error",
            "message": error or "recent search failed",
            "data": [],
        }

    response_dict = _response_to_dict(response)
    hits = response_dict.get("hits", {})
    rows = [
        {**item.get("_source", {}), "_id": item.get("_id")}
        for item in hits.get("hits", [])
        if isinstance(item, dict)
    ]

    return {
        "status": "success",
        "message": "ok",
        "data": rows,
        "index": settings.index_name,
    }
