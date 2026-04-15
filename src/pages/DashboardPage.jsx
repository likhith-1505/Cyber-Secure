import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Clock,
  Database,
  DoorClosed,
  House,
  Radar,
  RefreshCw,
  Shield,
  SquareArrowOutUpRight,
  Wifi,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL, createSimulatedEvent, fetchDashboard, notifySecurityDataChanged, subscribeSecurityDataChanged } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { getAlertSeverityBadgeClasses, getAlertStatusBadgeClasses } from '../utils/alertStyles'
import { formatToIST } from '../utils/timeFormat'

const DASHBOARD_SIM_DEVICE = {
  device_id: 'ESP32-PIR-001',
  device_name: 'Garage PIR Sensor',
  source_device: 'Garage PIR Sensor',
  source_type: 'Sensor',
  sensor_type: 'PIR',
}

const DASHBOARD_SIM_API_KEY =
  import.meta.env.VITE_PIR_API_KEY || '43zQHXeLHHKQsA069TOBOtTrMwzc29f8uBBbxjXHfLs'

const simulatedEventTemplates = {
  motion_detected: {
    severity: 'Medium',
    action_taken: 'Motion event queued for operator review',
    room_location: 'Garage',
  },
  unknown_device_attempt: {
    severity: 'High',
    action_taken: 'Unauthorized device handshake blocked',
    room_location: 'Network Segment A',
  },
  lock_access_denied: {
    severity: 'Medium',
    action_taken: 'Lock denial pattern flagged for review',
    room_location: 'Front Door',
  },
  camera_human_detected: {
    severity: 'High',
    action_taken: 'Human detection snapshot escalated',
    room_location: 'Front Door',
  },
}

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
  if (raw.startsWith('/')) {
    return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(raw)}`
  }
  return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(raw)}`
}

function buildDashboardViewModel(data) {
  const summary = data?.summary ?? {}
  const totalDevices = Number(summary.total_devices ?? 0)
  const devicesOnline = Number(summary.devices_online ?? 0)
  const activeAlerts = Number(summary.active_alerts ?? 0)
  const intrusionEventsToday = Number(summary.intrusion_events_today ?? 0)
  const failedAccessAttempts = Number(summary.failed_access_attempts ?? 0)
  const criticalIncidents24h = Number(summary.critical_incidents_24h ?? 0)
  const eventsLast24h = Number(summary.events_last_24h ?? 0)

  const alertsOverTimeData = Array.isArray(data?.alerts_over_time)
    ? data.alerts_over_time
    : []

  const statCards = [
    {
      title: 'Total Devices',
      value: String(totalDevices),
      delta: 'Registered endpoints',
      icon: House,
    },
    {
      title: 'Devices Online',
      value: String(devicesOnline),
      delta:
        totalDevices > 0
          ? `${((devicesOnline / totalDevices) * 100).toFixed(1)}% availability`
          : '0.0% availability',
      icon: Wifi,
    },
    {
      title: 'Active Alerts',
      value: String(activeAlerts),
      delta: activeAlerts > 0 ? 'Requires triage' : 'No active incidents',
      icon: AlertTriangle,
    },
    {
      title: 'Intrusion Events Today',
      value: String(intrusionEventsToday),
      delta: 'Since local midnight',
      icon: Radar,
    },
    {
      title: 'Failed Access Attempts',
      value: String(failedAccessAttempts),
      delta: 'Detected today',
      icon: DoorClosed,
    },
    {
      title: 'Critical Incidents (24h)',
      value: String(criticalIncidents24h),
      delta: `${eventsLast24h} events in last 24h`,
      icon: Shield,
    },
  ]

  const severityData = Array.isArray(data?.severityData)
    ? data.severityData
    : []

  const eventsByZoneData = Array.isArray(data?.eventsByZoneData)
    ? data.eventsByZoneData
    : []

  const deviceHealth = Array.isArray(data?.deviceHealth)
    ? data.deviceHealth
    : []

  const deviceHealthSummary = data?.deviceHealthSummary ?? {
    total_devices: totalDevices,
    warning_definition: 'low battery / weak signal / unstable',
    offline_definition: 'not reporting',
    problematic_devices: [],
  }

  const liveActivity = Array.isArray(data?.liveActivity)
    ? data.liveActivity.map((item) => ({
        entityType: item.entity_type || '',
        alertId: item.alert_id || null,
        eventId: item.event_id || null,
        time: item.time,
        action: item.action,
        zone: item.zone,
        level: item.level,
      }))
    : []

  const recentAlerts = Array.isArray(data?.recentAlerts)
    ? data.recentAlerts
    : []

  const elasticsearchPipeline = Array.isArray(data?.elasticsearchPipeline)
    ? data.elasticsearchPipeline
    : []

  const kibanaSnapshot = Array.isArray(data?.kibanaSnapshot)
    ? data.kibanaSnapshot
    : []

  const kibanaStatusNote = data?.kibanaStatusNote ?? null
  const lastCapturedEvidence = data?.lastCapturedEvidence ?? null

  return {
    totalDevices,
    statCards,
    alertsOverTimeData,
    eventsByZoneData,
    severityData,
    deviceHealth,
    deviceHealthSummary,
    liveActivity,
    recentAlerts,
    elasticsearchPipeline,
    kibanaSnapshot,
    kibanaStatusNote,
    lastCapturedEvidence,
  }
}

function SectionCard({ title, subtitle, action, children, className = '', onClick }) {
  const isInteractive = typeof onClick === 'function'

  return (
    <section
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        isInteractive
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onClick(event)
              }
            }
          : undefined
      }
      className={[
        'rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6',
        isInteractive ? 'cursor-pointer transition hover:border-violet-500/35' : '',
        className,
      ].join(' ')}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-slate-400">{subtitle}</p> : null}
        </div>
        {action ? <div>{action}</div> : null}
      </div>
      {children}
    </section>
  )
}

function DashboardPage() {
  const navigate = useNavigate()
  const [dashboardData, setDashboardData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedEventType, setSelectedEventType] = useState('motion_detected')
  const [isSimulating, setIsSimulating] = useState(false)
  const [simulateMessage, setSimulateMessage] = useState('')
  const [simulateError, setSimulateError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)

  const loadDashboard = async () => {
    setIsLoading(true)
    setError('')

    try {
      const data = await fetchDashboard()
      setDashboardData(data)
      setLastRefresh(new Date())
    } catch {
      setError('Unable to load dashboard data. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const refreshDashboardBackground = async () => {
    try {
      const data = await fetchDashboard()
      setDashboardData(data)
      setLastRefresh(new Date())
    } catch {
      // Silent fail on background refresh, don't interrupt the view
    }
  }

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const data = await fetchDashboard()
      setDashboardData(data)
      setLastRefresh(new Date())
    } catch {
      // Silent fail on manual refresh too
    } finally {
      setIsRefreshing(false)
    }
  }

  // Auto-refresh every 12 seconds
  useAutoRefresh(() => {
    fetchDashboard().then((data) => {
      setDashboardData(data)
      setLastRefresh(new Date())
    })
  }, 12000)

  useEffect(() => {
    loadDashboard()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(refreshDashboardBackground)
  }, [])

  const simulateEvent = async () => {
    const template = simulatedEventTemplates[selectedEventType]

    setIsSimulating(true)
    setSimulateMessage('')
    setSimulateError('')

    try {
      if (!DASHBOARD_SIM_API_KEY || DASHBOARD_SIM_API_KEY.startsWith('USE_')) {
        throw new Error('Dashboard simulate API key is missing. Set VITE_PIR_API_KEY to a valid seeded key.')
      }

      const response = await createSimulatedEvent({
        ...DASHBOARD_SIM_DEVICE,
        event_type: selectedEventType,
        ...template,
        api_key: DASHBOARD_SIM_API_KEY,
      })

      const generatedAlerts = Number(response.generated_alerts ?? 0)
      const message =
        generatedAlerts > 0
          ? `Event recorded. ${generatedAlerts} alert(s) generated.`
          : 'Event recorded successfully.'

      setSimulateMessage(message)
      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
    } catch (error) {
      setSimulateError(error?.message || 'Unable to simulate event. Please try again.')
    } finally {
      setIsSimulating(false)
    }
  }

  const viewModel = useMemo(
    () => buildDashboardViewModel(dashboardData),
    [dashboardData],
  )

  const handleLiveActivityClick = (item) => {
    const kind = String(item.entityType || '').toLowerCase()

    if (kind === 'alert') {
      if (item.alertId) {
        navigate(`/alerts?alert=${encodeURIComponent(item.alertId)}`)
      } else {
        navigate('/alerts')
      }
      return
    }

    if (item.eventId) {
      navigate(`/event-logs?event=${encodeURIComponent(item.eventId)}`)
      return
    }

    navigate('/event-logs')
  }

  const handleZoneWidgetClick = (event) => {
    const roomFromClick = event?.target
      ?.closest?.('[data-room]')
      ?.getAttribute('data-room')

    const fallbackRoom = viewModel.eventsByZoneData[0]?.zone || ''
    const room = (roomFromClick || fallbackRoom || '').trim()

    if (room) {
      navigate(`/event-logs?room=${encodeURIComponent(room)}`)
      return
    }

    navigate('/event-logs')
  }

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="flex items-center gap-3 text-slate-300">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
          <p className="text-sm">Loading dashboard data...</p>
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <p className="text-sm text-slate-300">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-3 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-200 hover:bg-violet-500/20"
        >
          Retry
        </button>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">Real-time security monitoring and analytics</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.open('/demo-mode', '_blank', 'noopener,noreferrer')}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-200 transition hover:bg-violet-500/20"
            title="Open Demo Mode in a new tab"
          >
            <SquareArrowOutUpRight size={14} />
            Launch Demo Mode
          </button>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed"
            title="Refresh dashboard data"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            {isRefreshing ? 'Refreshing' : 'Refresh'}
          </button>
          {lastRefresh ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
              <Clock size={12} />
                Last updated {formatToIST(lastRefresh)}
            </div>
          ) : null}
        </div>
      </div>

      <SectionCard
        title="Simulate Event"
        subtitle="Create test security events and push them through the live ingestion flow"
      >
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_auto] md:items-center">
          <select
            value={selectedEventType}
            onChange={(event) => setSelectedEventType(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            <option value="motion_detected">motion_detected</option>
            <option value="unknown_device_attempt">unknown_device_attempt</option>
            <option value="lock_access_denied">lock_access_denied</option>
            <option value="camera_human_detected">camera_human_detected</option>
          </select>

          <button
            type="button"
            onClick={simulateEvent}
            disabled={isSimulating}
            className="rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2.5 text-sm text-violet-200 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSimulating ? 'Simulating...' : 'Trigger Event'}
          </button>
        </div>

        {simulateMessage ? (
          <p className="mt-3 text-sm text-emerald-300">{simulateMessage}</p>
        ) : null}
        {simulateError ? <p className="mt-3 text-sm text-rose-300">{simulateError}</p> : null}
      </SectionCard>

      <SectionCard
        title="Last Captured Evidence"
        subtitle="Latest camera-related event with visual evidence"
      >
        {viewModel.lastCapturedEvidence ? (
          <div className="grid gap-4 md:grid-cols-[220px_1fr]">
            <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950/70">
              {resolveEvidenceImageUrl(viewModel.lastCapturedEvidence.evidence_image_path) ? (
                <img
                  src={resolveEvidenceImageUrl(viewModel.lastCapturedEvidence.evidence_image_path)}
                  alt="Last captured evidence"
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div className="flex h-44 items-center justify-center text-sm text-slate-500">
                  Evidence image unavailable
                </div>
              )}
            </div>
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-100">{viewModel.lastCapturedEvidence.event_type}</p>
                <span className={[
                  'rounded-full border px-2 py-0.5 text-xs',
                  getAlertSeverityBadgeClasses(viewModel.lastCapturedEvidence.severity),
                ].join(' ')}>
                  {viewModel.lastCapturedEvidence.severity}
                </span>
              </div>
              <p className="text-xs text-slate-400">Event ID: {viewModel.lastCapturedEvidence.event_id}</p>
              <p className="text-sm text-slate-300">Timestamp: {formatToIST(viewModel.lastCapturedEvidence.timestamp)}</p>
              <p className="text-sm text-slate-300">Location: {viewModel.lastCapturedEvidence.location || 'Unknown'}</p>
              <button
                type="button"
                onClick={() => navigate(`/event-logs?event=${encodeURIComponent(viewModel.lastCapturedEvidence.event_id)}`)}
                className="mt-1 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-200 transition hover:bg-violet-500/20"
              >
                Open in Event Logs
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-6 text-center">
            <p className="text-sm text-slate-300">No camera evidence captured yet.</p>
            <p className="mt-1 text-xs text-slate-500">Run Camera Intelligence infer-and-forward to populate evidence.</p>
          </div>
        )}
      </SectionCard>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {viewModel.statCards.map((card) => {
          const Icon = card.icon
          return (
            <article
              key={card.title}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]"
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-400">
                  {card.title}
                </p>
                <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 text-violet-300">
                  <Icon size={15} />
                </span>
              </div>
              <p className="text-2xl font-semibold text-slate-100">{card.value}</p>
              <p className="mt-1 text-xs text-slate-400">{card.delta}</p>
            </article>
          )
        })}
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <SectionCard
          title="Alerts Over Time"
          subtitle="Last 24 hours"
          className="xl:col-span-8"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={viewModel.alertsOverTimeData}>
                <XAxis
                  dataKey="hour"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={{ stroke: '#334155' }}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={{ stroke: '#334155' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '10px',
                    color: '#e2e8f0',
                  }}
                  labelStyle={{ color: '#e2e8f0' }}
                />
                <Line
                  type="monotone"
                  dataKey="alerts"
                  stroke="#a855f7"
                  strokeWidth={3}
                  dot={{ r: 3, fill: '#c084fc', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#e9d5ff' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Threat Severity Breakdown"
          subtitle="Current open and recent alerts"
          className="xl:col-span-4"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={viewModel.severityData}
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={92}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {viewModel.severityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '10px',
                    color: '#e2e8f0',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {viewModel.severityData.map((item) => (
              <div
                key={item.name}
                className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
              >
                <p className="text-slate-400">{item.name}</p>
                <p className="font-medium text-slate-100">{item.value} events</p>
              </div>
            ))}
          </div>
        </SectionCard>
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <SectionCard
          title="Events by Zone / Room"
          subtitle="Top affected areas today"
          className="xl:col-span-5"
          onClick={handleZoneWidgetClick}
        >
          {viewModel.eventsByZoneData.length > 1 ? (
            <div className="space-y-3">
              {viewModel.eventsByZoneData.map((item, index) => {
                const maxValue = Math.max(
                  1,
                  ...viewModel.eventsByZoneData.map((entry) => Number(entry.events || 0)),
                )
                const width = Math.max(8, (Number(item.events || 0) / maxValue) * 100)

                return (
                  <div
                    key={item.zone}
                    data-room={item.zone}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-100">
                        {index + 1}. {item.zone}
                      </p>
                      <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
                        {item.events} event{item.events === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800">
                      <div
                        className="h-2 rounded-full bg-violet-500"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : viewModel.eventsByZoneData.length === 1 ? (
            <div
              data-room={viewModel.eventsByZoneData[0].zone}
              className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-4"
            >
              <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Most active zone</p>
              <div className="mt-2 flex items-end justify-between gap-3">
                <p className="text-base font-semibold text-slate-100">{viewModel.eventsByZoneData[0].zone}</p>
                <span className="rounded-full border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
                  {viewModel.eventsByZoneData[0].events} event{viewModel.eventsByZoneData[0].events === 1 ? '' : 's'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                {viewModel.eventsByZoneData[0].events <= 2 ? 'Insight: low activity detected.' : 'Insight: normal activity pattern.'}
              </p>
              <div className="mt-3 h-2 rounded-full bg-slate-800">
                <div className="h-2 w-full rounded-full bg-violet-500" />
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No zone activity yet.</p>
          )}
          <p className="mt-3 text-xs text-slate-500">Click to open Event Logs for this zone.</p>
        </SectionCard>

        <SectionCard
          title="Device Health Summary"
          subtitle="Live status across registered endpoints"
          className="xl:col-span-3"
        >
          <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
            <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Total devices</p>
            <p className="mt-1 text-lg font-semibold text-slate-100">{viewModel.deviceHealthSummary.total_devices}</p>
            <p className="mt-2 text-xs text-slate-400">
              Warning = {viewModel.deviceHealthSummary.warning_definition}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Offline = {viewModel.deviceHealthSummary.offline_definition}
            </p>
          </div>

          <div className="space-y-3">
            {viewModel.deviceHealth.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm text-slate-400">{item.label}</p>
                  <p className={`text-sm font-semibold ${item.color}`}>{item.value}</p>
                </div>
                <div className="h-2 rounded-full bg-slate-800">
                  <div
                    className="h-2 rounded-full bg-violet-500"
                    style={{
                      width: `${Math.max(8, (item.value / Math.max(1, viewModel.totalDevices)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
            {viewModel.deviceHealth.length === 0 ? (
              <p className="text-sm text-slate-400">No device records available.</p>
            ) : null}
          </div>

          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
            <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Top problematic devices</p>
            {Array.isArray(viewModel.deviceHealthSummary.problematic_devices) &&
            viewModel.deviceHealthSummary.problematic_devices.length > 0 ? (
              <div className="mt-2 space-y-2">
                {viewModel.deviceHealthSummary.problematic_devices.map((item) => (
                  <div key={`${item.device}-${item.issue}`} className="flex items-start justify-between gap-3 text-sm">
                    <p className="text-slate-200">{item.device}</p>
                    <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                      {item.issue}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-400">No problematic devices right now.</p>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Live Activity Feed"
          subtitle="Latest operational events"
          className="xl:col-span-4"
        >
          <div className="space-y-3">
            {viewModel.liveActivity.map((item) => (
              <button
                type="button"
                key={`${item.time}-${item.action}`}
                onClick={() => handleLiveActivityClick(item)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-left transition hover:border-violet-500/40"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs tracking-wide text-slate-400">{item.time}</p>
                  <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                    {item.level}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-100">{item.action}</p>
                <p className="mt-1 text-xs text-slate-400">{item.zone}</p>
              </button>
            ))}
            {viewModel.liveActivity.length === 0 ? (
              <p className="text-sm text-slate-400">No recent events or alerts.</p>
            ) : null}
          </div>
        </SectionCard>
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <SectionCard
          title="Recent Alerts"
          subtitle="Most recent triage items"
          action={
            <span className="rounded-full border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
              SOC Queue
            </span>
          }
          className="xl:col-span-6"
        >
          <div className="space-y-3">
            {viewModel.recentAlerts.map((alert) => (
              <button
                type="button"
                key={alert.id}
                onClick={() => navigate(`/alerts?alert=${encodeURIComponent(alert.id)}`)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-left transition hover:border-violet-500/40"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-100">{alert.id}</p>
                  <span
                    className={[
                      'rounded-full border px-2 py-0.5 text-xs',
                      getAlertStatusBadgeClasses(alert.status),
                    ].join(' ')}
                  >
                    {alert.status}
                  </span>
                </div>
                <p className="text-sm text-slate-200">{alert.type}</p>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="text-slate-400">{alert.zone}</span>
                  <span
                    className={[
                      'rounded-full border px-2 py-0.5 text-[11px]',
                      getAlertSeverityBadgeClasses(alert.severity),
                    ].join(' ')}
                  >
                    {alert.severity}
                  </span>
                </div>
              </button>
            ))}
            {viewModel.recentAlerts.length === 0 ? (
              <p className="text-sm text-slate-400">No alerts have been generated yet.</p>
            ) : null}
          </div>
        </SectionCard>

        <SectionCard
          title="Elasticsearch Pipeline Status"
          subtitle="Telemetry ingestion health"
          className="xl:col-span-3"
        >
          <div className="space-y-3">
            {viewModel.elasticsearchPipeline.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-1 flex items-center gap-2 text-sm text-slate-200">
                  <Database size={14} className="text-violet-300" />
                  <p>{item.name}</p>
                </div>
                <p className="text-xs text-slate-400">{item.status}</p>
                <p className="mt-1 text-sm font-medium text-violet-200">{item.metric}</p>
              </div>
            ))}
            {viewModel.elasticsearchPipeline.length === 0 ? (
              <p className="text-sm text-slate-400">Pipeline status is unavailable.</p>
            ) : null}
          </div>
        </SectionCard>

        <SectionCard
          title="Kibana Analytics Snapshot"
          subtitle="Current workspace summary"
          className="xl:col-span-3"
        >
          <div className="space-y-3">
            {viewModel.kibanaSnapshot.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="flex items-center gap-2 text-sm text-slate-300">
                  <Activity size={14} className="text-violet-300" />
                  <span>{item.label}</span>
                </div>
                <span className="text-sm font-semibold text-slate-100">{item.value}</span>
              </div>
            ))}
            {viewModel.kibanaStatusNote ? (
              <div
                className={[
                  'rounded-xl px-4 py-3 text-sm',
                  viewModel.kibanaStatusNote.status === 'connected' || viewModel.kibanaStatusNote.status === 'reachable'
                    ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : viewModel.kibanaStatusNote.status === 'error'
                      ? 'border border-rose-500/30 bg-rose-500/10 text-rose-200'
                      : 'border border-amber-500/30 bg-amber-500/10 text-amber-200',
                ].join(' ')}
              >
                <div className="mb-1 flex items-center gap-2">
                  <BadgeCheck size={15} />
                  <span className="font-medium">{viewModel.kibanaStatusNote.title}</span>
                </div>
                <p className="text-xs opacity-90">{viewModel.kibanaStatusNote.detail}</p>
              </div>
            ) : null}
            {viewModel.kibanaSnapshot.length === 0 ? (
              <p className="text-sm text-slate-400">Kibana details are unavailable.</p>
            ) : null}
          </div>
        </SectionCard>
      </section>
    </div>
  )
}

export default DashboardPage
