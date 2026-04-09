from dataclasses import dataclass
import os


@dataclass(frozen=True)
class ElasticsearchSettings:
    url: str
    username: str | None
    password: str | None
    index_name: str


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def _optional(value: str) -> str | None:
    return value if value else None


def get_elasticsearch_settings() -> ElasticsearchSettings:
    return ElasticsearchSettings(
        url=_env("ELASTICSEARCH_URL"),
        username=_optional(_env("ELASTICSEARCH_USERNAME")),
        password=_optional(_env("ELASTICSEARCH_PASSWORD")),
        index_name=_env("ELASTICSEARCH_INDEX", "home-intrusion-events"),
    )