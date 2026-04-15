# Cyber Secure - Home Intrusion Detection

Cyber Secure is a full-stack smart-home security simulation platform for demo, testing, and local experimentation.

Repository: https://github.com/likhith-1505/Cyber-Secure

## Features

- Real-time security dashboard with analytics, alerts, logs, and notification center
- Trusted-device event ingestion with API key validation
- Plug-and-play IoT onboarding using a registration endpoint
- Demo Mode Control Center with one-click scenario triggers
- Camera intelligence inference and infer-and-forward pipeline
- Network Threat Monitor with suspicious and quarantined device visibility
- Settings with persistent controls and protected danger-zone actions
- Optional Elasticsearch/Kibana integration for indexing and monitoring

## Tech Stack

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

## Run Locally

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
cd /home/arc/Documents/Important/HomeIntrusion-Detection
npm install
npm run dev
```

3. Open application

- Frontend: http://127.0.0.1:5173
- Backend health: http://127.0.0.1:8000/health

## Demo Login

The UI currently uses a frontend-only demo login:

- Username: `Asta`
- Password: `asta15`

## Plug-and-Play Device Registration

Register a new device and immediately use returned credentials to post events.

### Register device

```bash
curl -X POST "http://127.0.0.1:8000/api/device/register" \
	-H "Content-Type: application/json" \
	-d '{
		"device_name": "Guest Room Sensor",
		"device_type": "sensor",
		"sensor_type": "PIR",
		"room_location": "Guest Room"
	}'
```

Example response:

```json
{
	"success": true,
	"device": {
		"device_id": "DEV-GUESTROOMSENSOR-001",
		"device_name": "Guest Room Sensor",
		"device_type": "sensor",
		"sensor_type": "PIR",
		"room_location": "Guest Room",
		"api_key": "<generated-api-key>",
		"is_trusted": true,
		"is_active": true,
		"created_at": "2026-04-15T10:20:30.000000"
	}
}
```

### Send event with returned credentials

```bash
curl -X POST "http://127.0.0.1:8000/api/events" \
	-H "Content-Type: application/json" \
	-d '{
		"device_id": "DEV-GUESTROOMSENSOR-001",
		"api_key": "<generated-api-key>",
		"event_type": "motion",
		"event_data": "Motion detected",
		"room_location": "Guest Room"
	}'
```

Newly registered devices are highlighted in the Devices page with `Trusted` and `New` badges, then transition to online status once events arrive.

## Demo Mode

Use Demo Mode Control Center to run guided scenarios for presentations:

- Motion detection events
- Unauthorized device attempts
- Camera intelligence forwarding scenarios
- Live output panel with reset options

Launch path: Dashboard -> `Launch Demo Mode`.

## Network Threat Monitoring

The system tracks and surfaces network-oriented security events, including repeated auth failures and quarantined devices.

Use the Network Threat Monitor page for:

- Threat counters and latest security event snapshot
- Suspicious or unknown device list
- Blocked or quarantined device list

## Core API Endpoints

- `GET /health`
- `POST /api/device/register`
- `GET /api/devices`
- `POST /api/events`
- `POST /api/events/simulate`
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
- `GET /api/network-threats`

## Notes

- Local DB: `backend/cyber_secure.db`
- YOLO model weights are downloaded on demand (for camera intelligence)
- Restart backend after route/model changes


