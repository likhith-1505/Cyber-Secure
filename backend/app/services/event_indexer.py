from app.models import Event
from app.services.elasticsearch_service import index_event_document


def index_event_to_elasticsearch(
    event: Event,
    telemetry: dict[str, object] | None = None,
) -> dict[str, object]:
    return index_event_document(event, telemetry=telemetry)