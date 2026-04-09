from dataclasses import dataclass
import os
from urllib.parse import urlparse


@dataclass(frozen=True)
class ElasticsearchSettings:
    url: str
    username: str | None
    password: str | None
    index_name: str
    request_timeout: int
    max_retries: int
    verify_certs: bool
    kibana_url: str
    kibana_verify_certs: bool
    kibana_request_timeout: int


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def _optional(value: str) -> str | None:
    return value if value else None


def _env_int(name: str, default: int) -> int:
    value = _env(name)
    if not value:
        return default
    try:
        return int(value)
    except ValueError:
        return default


def _env_bool(name: str, default: bool) -> bool:
    value = _env(name)
    if not value:
        return default
    return value.lower() in {"1", "true", "yes", "on"}


def get_elasticsearch_settings() -> ElasticsearchSettings:
    kibana_url = _env("KIBANA_URL", "https://localhost:5601")
    kibana_host = (urlparse(kibana_url).hostname or "").lower()
    is_local_kibana = kibana_host in {"localhost", "127.0.0.1", "::1"}

    return ElasticsearchSettings(
        url=_env("ELASTICSEARCH_URL"),
        username=_optional(_env("ELASTICSEARCH_USERNAME")),
        password=_optional(_env("ELASTICSEARCH_PASSWORD")),
        index_name=_env("ELASTICSEARCH_INDEX", "home-intrusion-events"),
        request_timeout=_env_int("ELASTICSEARCH_REQUEST_TIMEOUT", 8),
        max_retries=_env_int("ELASTICSEARCH_MAX_RETRIES", 2),
        verify_certs=_env_bool("ELASTICSEARCH_VERIFY_CERTS", False),
        kibana_url=kibana_url,
        kibana_verify_certs=_env_bool("KIBANA_VERIFY_CERTS", not is_local_kibana),
        kibana_request_timeout=_env_int("KIBANA_REQUEST_TIMEOUT", 5),
    )