from fastapi import APIRouter

from app.mock_data.data import MOCK_INTEGRATIONS
from app.services import check_elasticsearch_health, get_pipeline_info

router = APIRouter()


@router.get("/integrations")
def get_integrations():
    pipeline = get_pipeline_info()
    elastic = check_elasticsearch_health()

    return {
        "status": "success",
        "total": len(MOCK_INTEGRATIONS["integrations"]),
        "data": MOCK_INTEGRATIONS["integrations"],
        "elastic": {
            "elasticsearch_index": pipeline.get("elasticsearch_index"),
            "kibana_url": pipeline.get("kibana_url"),
            "connected": bool(elastic.get("reachable", False)),
        },
    }


@router.get("/integrations/elastic")
def get_elastic_integration_info() -> dict[str, object]:
    pipeline = get_pipeline_info()
    elastic = check_elasticsearch_health()

    return {
        "status": "success",
        "data": {
            "elasticsearch_url": pipeline.get("elasticsearch_url"),
            "elasticsearch_index": pipeline.get("elasticsearch_index"),
            "kibana_url": pipeline.get("kibana_url"),
            "elasticsearch_connected": bool(elastic.get("reachable", False)),
            "index_exists": bool(elastic.get("index_exists", False)),
            "cluster_status": elastic.get("cluster_status", "unknown"),
        },
    }
