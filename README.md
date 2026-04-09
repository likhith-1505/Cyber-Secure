# Home Intrusion Detection

A full-stack smart home security dashboard built with React and FastAPI.

The project simulates security events, generates alerts, tracks device and pipeline health, and exposes everything through a backend API. The frontend consumes live backend data (no static dashboard mock pages) and supports both manual refresh and lightweight auto-refresh on key monitoring views.

## Tech Stack

Frontend
- React 19 + Vite
- React Router
- Recharts
- Tailwind CSS
- Lucide icons

Backend
- FastAPI
- SQLAlchemy
- SQLite

Local Observability
- Elasticsearch 9.x
- Kibana 9.x

## Project Structure

```
HomeIntrusion-Detection/
├── src/                        # React app
│   ├── pages/                  # Dashboard, Alerts, Event Logs, etc.
│   ├── services/api.js         # Shared API client + refresh event helpers
│   └── hooks/useAutoRefresh.js # Mounted-page polling hook (12s default)
├── backend/
│   ├── app/
│   │   ├── api/routes/         # FastAPI route modules
│   │   ├── db/                 # SQLAlchemy setup/init
│   │   └── main.py             # FastAPI app entrypoint
│   ├── cyber_secure.db         # SQLite database
│   └── requirements.txt
└── README.md
```

## Features

- Live dashboard stats from backend aggregates
- Event simulation endpoint to generate real event + alert records
- Alerts page with filtering, status updates, and SOC-style triage flow
- Event Logs page with insertion-order sorting (`created_at`) and filtering
- Manual refresh controls on Dashboard, Alerts, and Event Logs
- Lightweight auto-refresh while pages are mounted
- Overlap-safe refresh behavior (no duplicate in-flight polling calls)

## API Overview

Base URL: `http://localhost:8000`

Core endpoints
- `GET /health`
- `GET /api/dashboard`
- `GET /api/devices`
- `GET /api/alerts`
- `PATCH /api/alerts/{alert_id}/status`
- `GET /api/logs`
- `POST /api/events`
- `GET /api/analytics`
- `GET /api/monitoring`
- `GET /api/integrations`
- `GET /api/settings`
- `GET /api/about`

## Frontend Routes

- `/dashboard`
- `/devices`
- `/alerts`
- `/event-logs`
- `/analytics`
- `/monitoring`
- `/integrations`
- `/settings`
- `/about`

## Local Setup

### 1. Backend

From project root:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend will be available at:
- `http://localhost:8000`
- Health check: `http://localhost:8000/health`

### 2. Frontend

From project root (new terminal):

```bash
npm install
npm run dev
```

Frontend will run at:
- `http://localhost:5173`

## Environment Configuration

Frontend API base URL can be overridden with:

```bash
VITE_API_BASE_URL=http://localhost:8000
```

If not set, the app defaults to `http://localhost:8000`.

## Build and Lint

```bash
npm run build
npm run preview
npm run lint
```

## Refresh Behavior (Monitoring Pages)

Dashboard, Alerts, and Event Logs use two refresh mechanisms:

- Manual refresh button for user-driven pull
- Auto-refresh interval (12 seconds by default) while page is mounted

Implementation notes:
- Polling is mount-scoped and cleaned up on unmount
- Overlapping requests are blocked by an in-flight guard
- API GET requests use `cache: no-store` to avoid stale responses

## Elasticsearch and Kibana (Local)

Current setup target:
- Single-node local development/demo
- Elasticsearch running locally with security enabled
- Kibana running locally

Kibana URLs:
- HTTP (default): `http://localhost:5601`
- HTTPS (if enabled in `kibana.yml`): `https://localhost:5601`

Common checks:

```bash
sudo systemctl status elasticsearch kibana --no-pager
sudo journalctl -u elasticsearch -u kibana -f
```

## Notes

- SQLite DB file is currently in `backend/cyber_secure.db`
- CORS is enabled in backend for common local frontend origins (`5173`, `3000`)
- The app is designed to run frontend and backend as separate local processes


