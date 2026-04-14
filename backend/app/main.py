from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.services import check_elasticsearch_health, get_pipeline_info
from app.db.init_db import init_db

app = FastAPI(
    title="Cyber-Secure Smart Home Intrusion Detection System API",
    version="0.1.0",
)

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)

camera_output_dir = Path(__file__).resolve().parents[1] / "camera_intelligence_output"
camera_output_dir.mkdir(parents=True, exist_ok=True)
app.mount(
    "/camera-intelligence-output",
    StaticFiles(directory=str(camera_output_dir)),
    name="camera_intelligence_output",
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/")
def read_root() -> dict[str, str]:
    return {
        "project": "Cyber-Secure Smart Home Intrusion Detection System",
        "api_status": "running",
    }


@app.get("/health")
def health_check() -> dict[str, object]:
    elastic = check_elasticsearch_health()
    pipeline = get_pipeline_info()

    return {
        "backend": "ok",
        "status": "healthy",
        "elasticsearch": {
            "configured": bool(elastic.get("configured", False)),
            "reachable": bool(elastic.get("reachable", False)),
            "index_exists": bool(elastic.get("index_exists", False)),
            "cluster_status": elastic.get("cluster_status", "unknown"),
        },
        "kibana": {
            "configured": bool(pipeline.get("kibana_url")),
            "url": pipeline.get("kibana_url"),
            "status": elastic.get("kibana_status", "disconnected"),
            "reachable": bool(elastic.get("kibana_reachable", False)),
        },
    }
