import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Camera,
  Clock,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react'
import {
  API_BASE_URL,
  createEvent,
  fetchAlerts,
  fetchElasticHealth,
  fetchIntegrations,
  fetchLatestAutomaticCameraResult,
  fetchNotifications,
  fullResetDanger,
  notifySecurityDataChanged,
  subscribeSecurityDataChanged,
} from '../services/api'
import { formatToIST } from '../utils/timeFormat'

const DEMO_API_KEYS = {
  pir: import.meta.env.VITE_PIR_API_KEY || '43zQHXeLHHKQsA069TOBOtTrMwzc29f8uBBbxjXHfLs',
  camera: import.meta.env.VITE_CAM_API_KEY || 'aCKxy0XkJqUr4I2TZTR6n5ZV7Cu1aTAfxN7dKALWzY8',
  door: import.meta.env.VITE_DOOR_API_KEY || '0dtM4nNKIYDd62SAkNSSsiIRi4rGTwc8cf-GGA0c29c',
  gateway: import.meta.env.VITE_GATEWAY_API_KEY || 'lSoQcnU49XqzvizhDGXFOi7QUc3Azqk19YpZBRcX5Tw',
}

const DEVICE_OPTIONS = [
  {
    id: 'pir',
    label: 'Garage PIR Sensor',
    payload: {
      device_id: 'ESP32-PIR-001',
      device_name: 'Garage PIR Sensor',
      source_device: 'Garage PIR Sensor',
      source_type: 'Sensor',
      sensor_type: 'PIR',
      api_key: DEMO_API_KEYS.pir,
    },
  },
  {
    id: 'camera',
    label: 'Front Door Camera',
    payload: {
      device_id: 'CAM-LIVING-001',
      device_name: 'Front Door Camera',
      source_device: 'Front Door Camera',
      source_type: 'Camera',
      sensor_type: 'Camera',
      api_key: DEMO_API_KEYS.camera,
    },
  },
  {
    id: 'door',
    label: 'Front Door Lock',
    payload: {
      device_id: 'FRONT-DOOR-LOCK-001',
      device_name: 'Front Door Lock',
      source_device: 'Front Door Lock',
      source_type: 'Lock',
      sensor_type: 'Lock',
      api_key: DEMO_API_KEYS.door,
    },
  },
  {
    id: 'gateway',
    label: 'Gateway Controller',
    payload: {
      device_id: 'GATEWAY-001',
      device_name: 'Gateway Controller',
      source_device: 'Gateway Controller',
      source_type: 'Gateway',
      sensor_type: 'Gateway',
      api_key: DEMO_API_KEYS.gateway,
    },
  },
]

const EVENT_OPTIONS = [
  'motion_detected',
  'unknown_device_attempt',
  'lock_access_denied',
  'camera_human_detected',
  'camera_pet_detected',
  'device_offline',
  'device_unstable',
]

const SEVERITY_OPTIONS = ['Low', 'Medium', 'High', 'Critical']

const LOCATION_OPTIONS = [
  'Front Door',
  'Garage',
  'Living Room',
  'Network Segment A',
  'Backyard',
]

function resolveEvidenceImageUrl(path) {
  const raw = String(path || '').trim()
  if (!raw) {
    return ''
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw
  }

  if (raw.startsWith('/camera-intelligence-output/')) {
    return `${API_BASE_URL}${raw}`
  }

  return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(raw)}`
}

function statusTone(ok) {
  return ok
    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
    : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
}

function extractEventId(response) {
  return (
    response?.data?.event_id ||
    response?.data?.id ||
    response?.event_id ||
    response?.id ||
    'n/a'
  )
}

function extractAlertId(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) {
    return 'n/a'
  }

  const latest = alerts[0]
  return latest?.alert_id || latest?.id || 'n/a'
}

function buildPayload({
  deviceId,
  eventType,
  severity,
  roomLocation,
  imagePath,
  networkStatus,
  forceInvalidAuth,
}) {
  const selectedDevice = DEVICE_OPTIONS.find((item) => item.id === deviceId) || DEVICE_OPTIONS[0]
  const base = {
    ...selectedDevice.payload,
    event_type: eventType,
    severity,
    room_location: roomLocation,
    action_taken: `Demo scenario: ${eventType.replace(/_/g, ' ')}`,
    network_status: networkStatus,
  }

  if (eventType.startsWith('camera_') && imagePath.trim()) {
    base.image_url = imagePath.trim()
    base.capture_reference = imagePath.trim()
  }

  if (forceInvalidAuth) {
    base.device_id = 'UNREGISTERED-DEMO-DEVICE-001'
    base.device_name = 'Untrusted Demo Device'
    base.source_device = 'Untrusted Demo Device'
    base.source_type = 'Gateway'
    base.sensor_type = 'Gateway'
    base.api_key = 'INVALID_DEMO_KEY'
  }

  return base
}

function DemoModePage() {
  const [manualForm, setManualForm] = useState({
    deviceId: 'pir',
    eventType: 'motion_detected',
    severity: 'High',
    roomLocation: 'Garage',
    imagePath: '',
    networkStatus: 'Online',
  })
  const [isTriggering, setIsTriggering] = useState(false)
  const [isResetting, setIsResetting] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [latestResult, setLatestResult] = useState(null)
  const [latestNotification, setLatestNotification] = useState(null)
  const [latestAlertId, setLatestAlertId] = useState('n/a')
  const [latestAutoEvidence, setLatestAutoEvidence] = useState(null)
  const [status, setStatus] = useState({
    backend: false,
    elasticsearch: false,
    kibana: false,
    cameraReadiness: false,
    kibanaLabel: 'Disconnected',
    clusterStatus: 'unknown',
  })

  const quickScenarios = useMemo(
    () => [
      {
        id: 'pir_intrusion',
        title: 'PIR Intrusion',
        subtitle: 'Garage motion detection with high severity',
        payload: () =>
          buildPayload({
            deviceId: 'pir',
            eventType: 'motion_detected',
            severity: 'High',
            roomLocation: 'Garage',
            imagePath: '',
            networkStatus: 'Online',
            forceInvalidAuth: false,
          }),
      },
      {
        id: 'unauthorized_rejection',
        title: 'Unauthorized Device Rejection',
        subtitle: 'Expected auth failure for an untrusted device',
        payload: () =>
          buildPayload({
            deviceId: 'gateway',
            eventType: 'unknown_device_attempt',
            severity: 'High',
            roomLocation: 'Network Segment A',
            imagePath: '',
            networkStatus: 'Unstable',
            forceInvalidAuth: true,
          }),
      },
      {
        id: 'camera_human',
        title: 'Camera Human Detection',
        subtitle: 'Runs camera-related event and automatic DL if image path is local',
        payload: () =>
          buildPayload({
            deviceId: 'camera',
            eventType: 'camera_human_detected',
            severity: 'High',
            roomLocation: 'Front Door',
            imagePath: manualForm.imagePath,
            networkStatus: 'Online',
            forceInvalidAuth: false,
          }),
      },
      {
        id: 'camera_pet',
        title: 'Camera Pet Detection',
        subtitle: 'Lower-risk camera event for false-positive demonstration',
        payload: () =>
          buildPayload({
            deviceId: 'camera',
            eventType: 'camera_pet_detected',
            severity: 'Low',
            roomLocation: 'Backyard',
            imagePath: manualForm.imagePath,
            networkStatus: 'Online',
            forceInvalidAuth: false,
          }),
      },
      {
        id: 'device_unstable',
        title: 'Device Offline / Unstable',
        subtitle: 'Connectivity degradation with low signal and battery',
        payload: () => ({
          ...buildPayload({
            deviceId: 'pir',
            eventType: 'device_unstable',
            severity: 'Medium',
            roomLocation: 'Garage',
            imagePath: '',
            networkStatus: 'Offline',
            forceInvalidAuth: false,
          }),
          battery_level: 18,
          signal_strength: 22,
        }),
      },
    ],
    [manualForm.imagePath],
  )

  const refreshDemoOutputs = async () => {
    const [alerts, notifications, autoResult] = await Promise.all([
      fetchAlerts(),
      fetchNotifications(1),
      fetchLatestAutomaticCameraResult(),
    ])

    setLatestAlertId(extractAlertId(alerts))
    setLatestNotification(notifications.notifications[0] || null)
    setLatestAutoEvidence(autoResult)
    setLastUpdated(new Date())
  }

  const refreshStatus = async () => {
    const [healthResponse, elastic, integrations] = await Promise.all([
      fetch(`${API_BASE_URL}/health`, { cache: 'no-store' }).then((response) => {
        if (!response.ok) {
          throw new Error('Unable to fetch backend health')
        }
        return response.json()
      }),
      fetchElasticHealth(),
      fetchIntegrations(),
    ])

    const kibanaIntegration = integrations.find((item) =>
      String(item?.name || '').toLowerCase().includes('kibana'),
    )

    setStatus({
      backend: String(healthResponse?.status || '').toLowerCase() === 'healthy',
      elasticsearch: Boolean(elastic?.reachable),
      kibana: String(healthResponse?.kibana?.status || '').toLowerCase() === 'connected',
      cameraReadiness: Boolean(DEMO_API_KEYS.camera && !DEMO_API_KEYS.camera.startsWith('USE_')),
      kibanaLabel: kibanaIntegration?.status || healthResponse?.kibana?.status || 'Disconnected',
      clusterStatus: healthResponse?.elasticsearch?.cluster_status || 'unknown',
    })
  }

  const refreshAll = async () => {
    setIsRefreshing(true)
    try {
      await Promise.all([refreshStatus(), refreshDemoOutputs()])
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    refreshAll().catch((error) => {
      setLatestResult({
        ok: false,
        label: 'Initialization',
        message: error?.message || 'Unable to load demo mode state',
        generatedAlerts: 0,
        eventId: 'n/a',
        timestamp: new Date(),
      })
    })
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(() => {
      refreshDemoOutputs().catch(() => {
        // Silent refresh fail for passive updates.
      })
    })
  }, [])

  const runScenario = async (label, payload) => {
    setIsTriggering(true)

    try {
      const response = await createEvent(payload)
      const generatedAlerts = Number(response?.generated_alerts || 0)

      setLatestResult({
        ok: true,
        label,
        message:
          generatedAlerts > 0
            ? `Event accepted, ${generatedAlerts} alert(s) generated.`
            : 'Event accepted without alerts.',
        generatedAlerts,
        eventId: extractEventId(response),
        timestamp: new Date(),
      })

      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
      await refreshDemoOutputs()
    } catch (error) {
      setLatestResult({
        ok: false,
        label,
        message: error?.message || 'Scenario trigger failed',
        generatedAlerts: 0,
        eventId: 'n/a',
        timestamp: new Date(),
      })
      await refreshDemoOutputs()
    } finally {
      setIsTriggering(false)
    }
  }

  const handleManualTrigger = async () => {
    const payload = buildPayload({
      deviceId: manualForm.deviceId,
      eventType: manualForm.eventType,
      severity: manualForm.severity,
      roomLocation: manualForm.roomLocation,
      imagePath: manualForm.imagePath,
      networkStatus: manualForm.networkStatus,
      forceInvalidAuth: false,
    })

    await runScenario('Manual Simulation', payload)
  }

  const handleIncidentReplay = async () => {
    setIsTriggering(true)
    const replaySteps = [
      {
        label: 'Replay Step 1: PIR Intrusion',
        payload: quickScenarios.find((item) => item.id === 'pir_intrusion')?.payload(),
      },
      {
        label: 'Replay Step 2: Camera Human Detection',
        payload: quickScenarios.find((item) => item.id === 'camera_human')?.payload(),
      },
      {
        label: 'Replay Step 3: Door Access Denied',
        payload: buildPayload({
          deviceId: 'door',
          eventType: 'lock_access_denied',
          severity: 'Medium',
          roomLocation: 'Front Door',
          imagePath: '',
          networkStatus: 'Online',
          forceInvalidAuth: false,
        }),
      },
    ]

    let completed = 0
    try {
      for (const step of replaySteps) {
        if (!step.payload) {
          continue
        }
        const response = await createEvent(step.payload)
        completed += 1
        setLatestResult({
          ok: true,
          label: step.label,
          message: 'Replay step completed.',
          generatedAlerts: Number(response?.generated_alerts || 0),
          eventId: extractEventId(response),
          timestamp: new Date(),
        })
      }

      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
      await refreshDemoOutputs()
      setLatestResult((current) => ({
        ...(current || {}),
        ok: true,
        label: 'Full Incident Replay',
        message: `Replay completed with ${completed} step(s).`,
        timestamp: new Date(),
      }))
    } catch (error) {
      setLatestResult({
        ok: false,
        label: 'Full Incident Replay',
        message: error?.message || 'Replay interrupted',
        generatedAlerts: 0,
        eventId: 'n/a',
        timestamp: new Date(),
      })
      await refreshDemoOutputs()
    } finally {
      setIsTriggering(false)
    }
  }

  const handleReset = async () => {
    if (!window.confirm('Reset all alerts, logs, and notifications for demo mode?')) {
      return
    }

    setIsResetting(true)
    try {
      await fullResetDanger('DELETE')
      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
      await refreshAll()
      setLatestResult({
        ok: true,
        label: 'Reset Demo State',
        message: 'Demo state reset completed.',
        generatedAlerts: 0,
        eventId: 'n/a',
        timestamp: new Date(),
      })
    } catch (error) {
      setLatestResult({
        ok: false,
        label: 'Reset Demo State',
        message: error?.message || 'Reset failed',
        generatedAlerts: 0,
        eventId: 'n/a',
        timestamp: new Date(),
      })
    } finally {
      setIsResetting(false)
    }
  }

  const evidenceUrl = resolveEvidenceImageUrl(latestAutoEvidence?.annotated_image_path)

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-slate-950 via-violet-950/40 to-slate-900 p-6 shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_26px_55px_rgba(2,6,23,0.55)] md:p-7">
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-14 h-56 w-56 rounded-full bg-fuchsia-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-violet-200">
              <Sparkles size={14} />
              Presentation Console
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-violet-100 md:text-4xl">
              Demo Mode Control Center
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-violet-100/75">
              Trigger major intrusion scenarios, monitor system readiness, and run a guided incident
              replay from one isolated page.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshAll}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/15 px-4 py-2.5 text-sm font-medium text-violet-100 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} />
              {isRefreshing ? 'Refreshing' : 'Refresh Status'}
            </button>
            <button
              type="button"
              onClick={() => window.open('/demo-mode', '_blank', 'noopener,noreferrer')}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-300/30 bg-slate-900/70 px-4 py-2.5 text-sm text-violet-100 transition hover:bg-slate-800"
            >
              <Play size={14} />
              Open In New Tab
            </button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Backend Health</p>
            <Shield size={14} className="text-violet-300" />
          </div>
          <p className={`inline-flex rounded-full border px-3 py-1 text-xs ${statusTone(status.backend)}`}>
            {status.backend ? 'Healthy' : 'Unavailable'}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Elasticsearch</p>
            <Activity size={14} className="text-violet-300" />
          </div>
          <p
            className={`inline-flex rounded-full border px-3 py-1 text-xs ${statusTone(status.elasticsearch)}`}
          >
            {status.elasticsearch ? `Reachable (${status.clusterStatus})` : 'Not reachable'}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Kibana Status</p>
            <AlertTriangle size={14} className="text-violet-300" />
          </div>
          <p className={`inline-flex rounded-full border px-3 py-1 text-xs ${statusTone(status.kibana)}`}>
            {status.kibana ? `Connected (${status.kibanaLabel})` : status.kibanaLabel}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 md:col-span-2 xl:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400">
              Camera Intelligence Readiness
            </p>
            <Camera size={14} className="text-violet-300" />
          </div>
          <p
            className={`inline-flex rounded-full border px-3 py-1 text-xs ${statusTone(status.cameraReadiness)}`}
          >
            {status.cameraReadiness
              ? 'Ready (camera API key configured for simulated camera events)'
              : 'Not ready (set VITE_CAM_API_KEY for full camera demo fidelity)'}
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-violet-100">Quick Scenario Triggers</h2>
            <p className="text-sm text-slate-400">One-click scenarios for presentation flow.</p>
          </div>
          <button
            type="button"
            onClick={handleIncidentReplay}
            disabled={isTriggering}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2.5 text-sm text-violet-100 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Zap size={14} />
            Full Incident Replay
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {quickScenarios.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              onClick={() => runScenario(scenario.title, scenario.payload())}
              disabled={isTriggering}
              className="group rounded-2xl border border-violet-500/25 bg-gradient-to-br from-slate-950 to-violet-950/30 p-4 text-left transition hover:border-violet-400/60 hover:shadow-[0_0_0_1px_rgba(167,139,250,0.2),0_14px_28px_rgba(2,6,23,0.5)] disabled:cursor-not-allowed disabled:opacity-65"
            >
              <p className="text-base font-semibold text-violet-100 transition group-hover:text-violet-50">
                {scenario.title}
              </p>
              <p className="mt-2 text-sm text-slate-300">{scenario.subtitle}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-lg font-semibold text-violet-100">Manual Simulation Panel</h2>
          <p className="mt-1 text-sm text-slate-400">
            Customize payload fields while keeping existing backend logic unchanged.
          </p>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="space-y-1.5 text-sm text-slate-300">
              <span>Device</span>
              <select
                value={manualForm.deviceId}
                onChange={(event) =>
                  setManualForm((current) => ({ ...current, deviceId: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-3 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
              >
                {DEVICE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-sm text-slate-300">
              <span>Event Type</span>
              <select
                value={manualForm.eventType}
                onChange={(event) =>
                  setManualForm((current) => ({ ...current, eventType: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-3 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
              >
                {EVENT_OPTIONS.map((eventType) => (
                  <option key={eventType} value={eventType}>
                    {eventType}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-sm text-slate-300">
              <span>Severity</span>
              <select
                value={manualForm.severity}
                onChange={(event) =>
                  setManualForm((current) => ({ ...current, severity: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-3 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
              >
                {SEVERITY_OPTIONS.map((severity) => (
                  <option key={severity} value={severity}>
                    {severity}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-sm text-slate-300">
              <span>Room / Location</span>
              <select
                value={manualForm.roomLocation}
                onChange={(event) =>
                  setManualForm((current) => ({ ...current, roomLocation: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-3 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
              >
                {LOCATION_OPTIONS.map((location) => (
                  <option key={location} value={location}>
                    {location}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-sm text-slate-300">
              <span>Network Status</span>
              <select
                value={manualForm.networkStatus}
                onChange={(event) =>
                  setManualForm((current) => ({ ...current, networkStatus: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-3 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
              >
                <option value="Online">Online</option>
                <option value="Unstable">Unstable</option>
                <option value="Offline">Offline</option>
              </select>
            </label>

            <label className="space-y-1.5 text-sm text-slate-300 md:col-span-2">
              <span>Optional Image Path (camera events)</span>
              <input
                type="text"
                value={manualForm.imagePath}
                onChange={(event) =>
                  setManualForm((current) => ({ ...current, imagePath: event.target.value }))
                }
                placeholder="/absolute/path/to/camera-image.jpg"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-3 text-sm text-slate-200 placeholder:text-slate-500 outline-none ring-violet-500/50 focus:ring-2"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleManualTrigger}
            disabled={isTriggering}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/15 px-5 py-3 text-sm font-medium text-violet-100 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play size={14} />
            {isTriggering ? 'Triggering...' : 'Trigger Manual Simulation'}
          </button>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-lg font-semibold text-violet-100">Live Output</h2>
          <p className="mt-1 text-sm text-slate-400">
            Snapshot of the latest demo execution and downstream responses.
          </p>

          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Latest Event Result</p>
              <p className="mt-1 font-semibold text-slate-100">{latestResult?.label || 'No run yet'}</p>
              <p
                className={`mt-1 text-xs ${latestResult?.ok ? 'text-emerald-300' : 'text-amber-300'}`}
              >
                {latestResult?.message || 'Run a scenario to populate this panel.'}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Generated Alerts</p>
                <p className="mt-1 text-lg font-semibold text-violet-100">
                  {latestResult?.generatedAlerts ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Latest Alert / Event ID</p>
                <p className="mt-1 text-sm font-semibold text-violet-100">
                  {latestAlertId} / {latestResult?.eventId || 'n/a'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Latest Notification</p>
              <p className="mt-1 text-sm font-semibold text-slate-100">
                {latestNotification?.title || 'No notifications yet'}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                {latestNotification?.message || 'Trigger an event to produce notification activity.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">
                Latest Annotated Evidence
              </p>
              {evidenceUrl ? (
                <a
                  href={evidenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block overflow-hidden rounded-lg border border-violet-500/30"
                >
                  <img
                    src={evidenceUrl}
                    alt="Latest annotated evidence"
                    className="h-44 w-full object-cover transition duration-500 hover:scale-[1.02]"
                  />
                </a>
              ) : (
                <p className="mt-2 text-xs text-slate-400">
                  No annotated evidence available yet. Trigger a camera scenario with a valid local image
                  path.
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={12} />
              Last updated: {lastUpdated ? formatToIST(lastUpdated) : 'n/a'}
            </span>
          </div>
        </article>
      </section>

      <section className="rounded-2xl border border-rose-500/30 bg-gradient-to-r from-rose-950/20 via-slate-900 to-violet-950/20 p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-rose-100">Reset Demo State</h2>
            <p className="mt-1 text-sm text-slate-300">
              Clears alerts, logs, and notifications using the existing full-reset endpoint.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            disabled={isResetting}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-100 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RotateCcw size={14} className={isResetting ? 'animate-spin' : ''} />
            {isResetting ? 'Resetting...' : 'Reset Demo State'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default DemoModePage