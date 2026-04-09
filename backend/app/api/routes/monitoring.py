from fastapi import APIRouter

from app.mock_data.data import MOCK_MONITORING
from app.services import check_elasticsearch_health, get_pipeline_info

router = APIRouter()


@router.get("/monitoring")
def get_monitoring():
    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()

    return {
        "status": "success",
        "data": {
            **MOCK_MONITORING,
            "elastic_pipeline": {
                "backend_reachable": True,
                "elasticsearch_configured": bool(pipeline.get("elasticsearch_url")),
                "elasticsearch_reachable": bool(elastic.get("reachable", False)),
                "index_exists": bool(elastic.get("index_exists", False)),
                "indexing_active": bool(elastic.get("reachable", False))
                and bool(elastic.get("index_exists", False)),
                "kibana_configured": bool(pipeline.get("kibana_url")),
                "kibana_url": pipeline.get("kibana_url"),
                "elasticsearch_index": pipeline.get("elasticsearch_index"),
                "cluster_status": elastic.get("cluster_status", "unknown"),
                "error": elastic.get("error"),
            },
        },
    }


@router.get("/monitoring/elastic-health")
def get_elastic_health() -> dict[str, object]:
    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()

    return {
        "status": "success",
        "data": {
            "backend_reachable": True,
            "elasticsearch": elastic,
            "pipeline": pipeline,
            "kibana_configured": bool(pipeline.get("kibana_url")),
        },
    }
