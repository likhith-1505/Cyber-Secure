import { useEffect, useState } from 'react'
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
  inferAndForwardCameraIntelligence,
  notifySecurityDataChanged,
  subscribeSecurityDataChanged,
} from '../services/api'
import { formatToIST } from '../utils/timeFormat'

const DEMO_API_KEYS = {
  pir: import.meta.env.VITE_PIR_API_KEY || '43zQHXeLHHKQsA069TOBOtTrMwzc29f8uBBbxjXHfLs',
  camera:
    import.meta.env.VITE_CAM_API_KEY ||
    import.meta.env.VITE_CAMERA_API_KEY ||
    'aCKxy0XkJqUr4I2TZTR6n5ZV7Cu1aTAfxN7dKALWzY8',
  door: import.meta.env.VITE_DOOR_API_KEY || '0dtM4nNKIYDd62SAkNSSsiIRi4rGTwc8cf-GGA0c29c',
  gateway: import.meta.env.VITE_GATEWAY_API_KEY || 'lSoQcnU49XqzvizhDGXFOi7QUc3Azqk19YpZBRcX5Tw',
}

const DEMO_DEFAULT_HUMAN_IMAGE = '/home/arc/Pictures/theif1.jpg'
const DEMO_DEFAULT_PET_IMAGE = '/home/arc/Pictures/cat.jpg'
const DEMO_FALLBACK_HUMAN_IMAGE =
  '/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/person.jpg'
const DEMO_FALLBACK_PET_IMAGE =
  '/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/cat.jpg'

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
    base.device_id = 'CAM-LIVING-001'
    base.device_name = 'Front Door Camera'
    base.source_device = 'Front Door Camera'
    base.source_type = 'Camera'
    base.sensor_type = 'Camera'
    base.api_key = 'INVALID_DEMO_KEY'
  }

  return base
}

function DemoModePage() {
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

  const quickScenarios = [
    {
      id: 'pir_intrusion',
      title: 'PIR Intrusion',
      subtitle: 'Creates a motion event through /api/events',
    },
    {
      id: 'unauthorized_rejection',
      title: 'Unauthorized Device Rejection',
      subtitle: 'Sends invalid API key and expects auth failure',
    },
    {
      id: 'camera_human',
      title: 'Camera Human Detection',
      subtitle: 'Infer-and-forward using /home/arc/Pictures/theif1.jpg',
    },
    {
      id: 'camera_pet',
      title: 'Camera Pet Detection',
      subtitle: 'Infer-and-forward using /home/arc/Pictures/cat.jpg',
    },
    {
      id: 'device_unstable',
      title: 'Device Offline / Unstable',
      subtitle: 'Connectivity degradation via /api/events',
    },
  ]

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

  const runEventScenario = async (label, payload, explanation) => {
    setIsTriggering(true)

    try {
      const response = await createEvent(payload)
      const generatedAlerts = Number(response?.generated_alerts || 0)

      setLatestResult({
        ok: true,
        label,
        statusText: 'Success',
        message:
          generatedAlerts > 0
            ? `Event accepted, ${generatedAlerts} alert(s) generated.`
            : 'Event accepted without alerts.',
        generatedAlerts,
        eventId: extractEventId(response),
        explanation,
        annotatedImagePath: response?.auto_camera_dl?.annotated_image_path || null,
        timestamp: new Date(),
      })

      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
      await refreshDemoOutputs()
    } catch (error) {
      setLatestResult({
        ok: false,
        label,
        statusText: 'Failure',
        message: error?.message || 'Scenario trigger failed',
        generatedAlerts: 0,
        eventId: 'n/a',
        explanation,
        annotatedImagePath: null,
        timestamp: new Date(),
      })
      await refreshDemoOutputs()
    } finally {
      setIsTriggering(false)
    }
  }

  const runCameraScenario = async (label, imagePath, fallbackImagePath, explanation) => {
    const cameraDemoKey = String(DEMO_API_KEYS.camera || '').trim()
    if (!cameraDemoKey || cameraDemoKey.startsWith('USE_')) {
      setLatestResult({
        ok: false,
        label,
        statusText: 'Failure',
        message: 'Camera demo key not configured',
        generatedAlerts: 0,
        eventId: 'n/a',
        explanation,
        annotatedImagePath: null,
        timestamp: new Date(),
      })
      return
    }

    setIsTriggering(true)

    try {
      let response
      try {
        response = await inferAndForwardCameraIntelligence({
          image_path: imagePath,
          confidence_threshold: 0.35,
          forward_context: {
            device_id: 'CAM-LIVING-001',
            device_name: 'Living Room Camera',
            source_device: 'Living Room Camera',
            room_location: 'Living Room',
            api_key: cameraDemoKey,
          },
        })
      } catch (primaryError) {
        const primaryMessage = String(primaryError?.message || '').toLowerCase()
        const shouldRetryWithFallback =
          fallbackImagePath &&
          fallbackImagePath !== imagePath &&
          (primaryMessage.includes('not found') || primaryMessage.includes('404'))

        if (!shouldRetryWithFallback) {
          throw primaryError
        }

        response = await inferAndForwardCameraIntelligence({
          image_path: fallbackImagePath,
          confidence_threshold: 0.35,
          forward_context: {
            device_id: 'CAM-LIVING-001',
            device_name: 'Living Room Camera',
            source_device: 'Living Room Camera',
            room_location: 'Living Room',
            api_key: cameraDemoKey,
          },
        })
      }

      const forwardResult = response?.forward_result || null
      const generatedAlerts = Number(forwardResult?.generated_alerts || 0)

      setLatestResult({
        ok: Boolean(response?.forwarded),
        label,
        statusText: response?.forwarded ? 'Success' : 'Failure',
        message: response?.message || 'Camera scenario completed.',
        generatedAlerts,
        eventId: extractEventId(forwardResult),
        explanation,
        annotatedImagePath: response?.inference?.annotated_image_path || null,
        timestamp: new Date(),
      })

      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
      await refreshDemoOutputs()
    } catch (error) {
      setLatestResult({
        ok: false,
        label,
        statusText: 'Failure',
        message: error?.message || 'Camera scenario failed',
        generatedAlerts: 0,
        eventId: 'n/a',
        explanation,
        annotatedImagePath: null,
        timestamp: new Date(),
      })
      await refreshDemoOutputs()
    } finally {
      setIsTriggering(false)
    }
  }

  const triggerQuickScenario = async (scenarioId) => {
    if (scenarioId === 'camera_human') {
      await runCameraScenario(
        'Camera Human Detection',
        DEMO_DEFAULT_HUMAN_IMAGE,
          DEMO_FALLBACK_HUMAN_IMAGE,
        'YOLO inference is run first, then a camera event is forwarded with trusted context.',
      )
      return
    }

    if (scenarioId === 'camera_pet') {
      await runCameraScenario(
        'Camera Pet Detection',
        DEMO_DEFAULT_PET_IMAGE,
          DEMO_FALLBACK_PET_IMAGE,
        'YOLO inference is run on the pet image, then forwarded to event ingestion for monitoring.',
      )
      return
    }

    if (scenarioId === 'pir_intrusion') {
      await runEventScenario(
        'PIR Intrusion',
        buildPayload({
          deviceId: 'pir',
          eventType: 'motion_detected',
          severity: 'High',
          roomLocation: 'Garage',
          imagePath: '',
          networkStatus: 'online',
          forceInvalidAuth: false,
        }),
        'Garage PIR motion is sent via /api/events with a trusted PIR API key.',
      )
      return
    }

    if (scenarioId === 'unauthorized_rejection') {
      await runEventScenario(
        'Unauthorized Device Rejection',
        buildPayload({
          deviceId: 'camera',
          eventType: 'camera_human_detected',
          severity: 'High',
          roomLocation: 'Front Door',
          imagePath: DEMO_DEFAULT_HUMAN_IMAGE,
          networkStatus: 'unstable',
          forceInvalidAuth: true,
        }),
        'A known camera device is submitted with an invalid API key to force authentication rejection.',
      )
      return
    }

    if (scenarioId === 'device_unstable') {
      await runEventScenario(
        'Device Offline / Unstable',
        {
          ...buildPayload({
            deviceId: 'pir',
            eventType: 'device_unstable',
            severity: 'Medium',
            roomLocation: 'Garage',
            imagePath: '',
            networkStatus: 'offline',
            forceInvalidAuth: false,
          }),
          battery_level: 18,
          signal_strength: 22,
        },
        'A low battery and weak signal payload is sent with network_status=offline.',
      )
    }
  }

  const handleIncidentReplay = async () => {
    setIsTriggering(true)
    const replaySteps = [
      {
        label: 'Replay Step 1: PIR Intrusion',
        payload: buildPayload({
          deviceId: 'pir',
          eventType: 'motion_detected',
          severity: 'High',
          roomLocation: 'Garage',
          imagePath: '',
          networkStatus: 'online',
          forceInvalidAuth: false,
        }),
      },
      {
        label: 'Replay Step 2: Camera Human Detection',
        payload: null,
      },
      {
        label: 'Replay Step 3: Door Access Denied',
        payload: buildPayload({
          deviceId: 'door',
          eventType: 'lock_access_denied',
          severity: 'Medium',
          roomLocation: 'Front Door',
          imagePath: '',
            networkStatus: 'online',
          forceInvalidAuth: false,
        }),
      },
    ]

    let completed = 0
    try {
      for (let index = 0; index < replaySteps.length; index += 1) {
        const step = replaySteps[index]
        if (index === 1) {
          const response = await inferAndForwardCameraIntelligence({
            image_path: DEMO_DEFAULT_HUMAN_IMAGE,
            confidence_threshold: 0.35,
            forward_context: {
              device_id: 'CAM-LIVING-001',
              device_name: 'Front Door Camera',
              source_device: 'Front Door Camera',
              room_location: 'Front Door',
              api_key: DEMO_API_KEYS.camera,
            },
          })
          completed += 1
          setLatestResult({
            ok: Boolean(response?.forwarded),
            label: step.label,
            statusText: response?.forwarded ? 'Success' : 'Failure',
            message: response?.message || 'Replay step completed.',
            generatedAlerts: Number(response?.forward_result?.generated_alerts || 0),
            eventId: extractEventId(response?.forward_result),
            explanation: 'Camera replay step uses infer-and-forward with default human image.',
            annotatedImagePath: response?.inference?.annotated_image_path || null,
            timestamp: new Date(),
          })
          continue
        }

        if (!step.payload) {
          continue
        }
        const response = await createEvent(step.payload)
        completed += 1
        setLatestResult({
          ok: true,
          label: step.label,
          statusText: 'Success',
          message: 'Replay step completed.',
          generatedAlerts: Number(response?.generated_alerts || 0),
          eventId: extractEventId(response),
          explanation: 'Replay step sent through /api/events.',
          annotatedImagePath: response?.auto_camera_dl?.annotated_image_path || null,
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
        statusText: 'Success',
        message: `Replay completed with ${completed} step(s).`,
        explanation: 'Runs PIR event, camera infer-and-forward, and lock denial event in sequence.',
        timestamp: new Date(),
      }))
    } catch (error) {
      setLatestResult({
        ok: false,
        label: 'Full Incident Replay',
        statusText: 'Failure',
        message: error?.message || 'Replay interrupted',
        generatedAlerts: 0,
        eventId: 'n/a',
        explanation: 'Replay stopped because one of the steps failed.',
        annotatedImagePath: null,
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
        statusText: 'Success',
        message: 'Demo state reset completed.',
        generatedAlerts: 0,
        eventId: 'n/a',
        explanation: 'Clears alerts, event logs, and notifications for a fresh presentation run.',
        annotatedImagePath: null,
        timestamp: new Date(),
      })
    } catch (error) {
      setLatestResult({
        ok: false,
        label: 'Reset Demo State',
        statusText: 'Failure',
        message: error?.message || 'Reset failed',
        generatedAlerts: 0,
        eventId: 'n/a',
        explanation: 'Reset action failed, verify backend availability and permissions.',
        annotatedImagePath: null,
        timestamp: new Date(),
      })
    } finally {
      setIsResetting(false)
    }
  }

  const evidenceUrl = resolveEvidenceImageUrl(
    latestResult?.annotatedImagePath || latestAutoEvidence?.annotated_image_path,
  )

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
              onClick={() => triggerQuickScenario(scenario.id)}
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

      <section>
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-lg font-semibold text-violet-100">Live Output</h2>
          <p className="mt-1 text-sm text-slate-400">
            Snapshot of the latest one-click scenario result.
          </p>

          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Status</p>
              <p className="mt-1 font-semibold text-slate-100">{latestResult?.label || 'No run yet'}</p>
              <p
                className={`mt-1 text-xs ${latestResult?.ok ? 'text-emerald-300' : 'text-amber-300'}`}
              >
                {latestResult?.statusText || 'Waiting'}: {latestResult?.message || 'Run a scenario to populate this panel.'}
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
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Latest Event ID</p>
                <p className="mt-1 text-sm font-semibold text-violet-100">
                  {latestResult?.eventId || 'n/a'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Explanation</p>
              <p className="mt-1 text-xs text-slate-300">
                {latestResult?.explanation || 'Each button runs a predefined scenario with no manual input required.'}
              </p>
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
                  No annotated evidence available yet.
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={12} />
              Last updated: {lastUpdated ? formatToIST(lastUpdated) : 'n/a'}
            </span>
            <span className="text-violet-200">Latest alert ID: {latestAlertId}</span>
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