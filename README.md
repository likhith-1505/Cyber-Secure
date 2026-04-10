# Home Intrusion Detection

This project is a local smart-home security lab you can run end-to-end.

It gives you:
- a live React dashboard
- a FastAPI backend for device events
- alert generation and notifications
- trusted-device authentication with API keys
- optional Elasticsearch/Kibana indexing
- camera intelligence inference that can forward detections into the same event pipeline

## Stack

Frontend:
- React + Vite
- Tailwind CSS
- Recharts

Backend:
- FastAPI
- SQLAlchemy
- SQLite

Observability:
- Elasticsearch
- Kibana

## Quick Start

1. Start backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

2. Start frontend (new terminal)

```bash
cd /path/to/HomeIntrusion-Detection
npm install
npm run dev
```

3. Open UI

- Frontend: http://127.0.0.1:5173
- Backend health: http://127.0.0.1:8000/health

## Login

The UI is protected by a **frontend-only login layer**. Use the demo credentials:

- **Username:** `Asta`
- **Password:** `asta15`

Session persists in browser localStorage. Click **Logout** in the header to clear the session and return to login.

No backend API changes; credentials are hardcoded in [src/services/auth.js](src/services/auth.js) for demo purposes.

## Device Auth Setup (One-Time)

Run this once to seed trusted devices (or after DB reset):

```bash
cd backend
source .venv/bin/activate
python3 seed_trusted_devices.py
```

Then export keys in the same shell where you run simulation/demo commands:

```bash
export PIR_API_KEY="<pir-key>"
export DOOR_API_KEY="<door-key>"
export CAM_API_KEY="<camera-key>"
export GATEWAY_API_KEY="<gateway-key>"
```

## Demo Scenarios (Clean and Repeatable)

Use the helper script to avoid noisy continuous traffic:

```bash
cd backend
source .venv/bin/activate

./demo_scenarios.sh pir
./demo_scenarios.sh unauthorized
./demo_scenarios.sh camera
```

Or run all three in order:

```bash
./demo_scenarios.sh all
```

What each one does:
- `pir`: sends one trusted PIR motion event
- `unauthorized`: sends one rogue/unregistered device event (expected 401)
- `camera`: runs inference and forwards a person detection event

## Settings Page (Functional)

The Settings page now persists real controls:
- Away Mode
- Alert Notifications
- Device Auto-Block
- Motion Sensitivity
- Intrusion Sensitivity
- Theme (Dark, Light, System)

Theme is applied immediately and survives refresh.

## Live Data & Auto-Refresh

All main pages (Devices, Monitoring, Analytics, Integrations) now feature:
- **Auto-refresh every 12 seconds** when the browser tab is active (pauses when minimized)
- **Event-sync refresh** that triggers immediately when new security data arrives
- **Manual refresh button** with animated spinner for on-demand data updates
- **Notification panel** with scroll position reset on open, ensuring header actions (Mark all as read, Clear all, Close) are always visible

Real-time data flows without requiring hard page refreshes.

## Danger Zone Actions

Settings includes protected destructive actions with confirmation:
- Clear Alerts
- Clear Event Logs
- Clear Notifications
- Full System Reset / Delete All Data

For safety, each action requires typing `DELETE`.

Full reset clears security runtime data and settings, and attempts to clear indexed Elasticsearch docs. Trusted devices remain preserved so auth setup is not lost.

## Stability & Reliability

Recent improvements:
- **Notification polling** no longer has race conditions; overlapping requests are prevented
- **Event Logs sorting** is safe against missing/malformed timestamps
- **Settings validation** safely handles malformed numeric payloads
- **Auto-refresh** avoids interval churn via callback stabilization
- **Demo full-reset** clears both persistent (SQLite) and ephemeral (in-memory security state) data
- **Configure button** on Integrations page is explicitly marked read-only (demo mode)

## Useful Endpoints

- `GET /health`
- `POST /api/events`
- `GET /api/dashboard`
- `GET /api/alerts`
- `GET /api/logs`
- `GET /api/notifications`
- `GET /api/settings`
- `PATCH /api/settings`
- `POST /api/settings/danger/clear-alerts`
- `POST /api/settings/danger/clear-event-logs`
- `POST /api/settings/danger/clear-notifications`
- `POST /api/settings/danger/full-reset`
- `POST /api/camera/intelligence/infer`
- `POST /api/camera/intelligence/infer-and-forward`

## Notes

- Primary local DB: `backend/cyber_secure.db`
- YOLO weights are downloaded locally as needed (`backend/yolov8n.pt`)
- If backend code changes, restart uvicorn to pick up new routes/models


