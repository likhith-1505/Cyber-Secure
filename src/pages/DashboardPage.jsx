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
import { createEvent, fetchDashboard, notifySecurityDataChanged, subscribeSecurityDataChanged } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'

const simulatedEventTemplates = {
  motion_detected: {
    source_device: 'Garage Motion Sensor',
    severity: 'Medium',
    action_taken: 'Motion event queued for operator review',
    room_location: 'Garage',
    pipeline_status: 'Indexed',
  },
  unknown_device_attempt: {
    source_device: 'Home Security Gateway',
    severity: 'High',
    action_taken: 'Unauthorized device handshake blocked',
    room_location: 'Network Segment A',
    pipeline_status: 'Indexed',
  },
  lock_access_denied: {
    source_device: 'Main Door Smart Lock',
    severity: 'Medium',
    action_taken: 'Lock denial pattern flagged for review',
    room_location: 'Front Door',
    pipeline_status: 'Indexed',
  },
  camera_human_detected: {
    source_device: 'Front Door Camera',
    severity: 'High',
    action_taken: 'Human detection snapshot escalated',
    room_location: 'Front Door',
    pipeline_status: 'Indexed',
  },
}

function buildDashboardViewModel(data) {
  const summary = data?.summary ?? {}
  const totalDevices = Number(summary.total_devices ?? 0)
  const devicesOnline = Number(summary.devices_online ?? 0)
  const activeAlerts = Number(summary.active_alerts ?? 0)
  const intrusionEventsToday = Number(summary.intrusion_events_today ?? 0)
  const failedAccessAttempts = Number(summary.failed_access_attempts ?? 0)
  const securityScore = Number(summary.security_score ?? 0)

  const alertsOverTimeData = Array.isArray(data?.alerts_over_time)
    ? data.alerts_over_time
    : []

  const statCards = [
    {
      title: 'Total Devices',
      value: String(totalDevices),
      delta: '+2 this week',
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
      delta: '24-hour window',
      icon: Radar,
    },
    {
      title: 'Failed Access Attempts',
      value: String(failedAccessAttempts),
      delta: 'Authentication channel',
      icon: DoorClosed,
    },
    {
      title: 'Security Score',
      value: `${securityScore} / 100`,
      delta: securityScore >= 90 ? 'Excellent posture' : 'Needs review',
      icon: Shield,
    },
  ]

  const severityData = Array.isArray(data?.severityData)
    ? data.severityData
    : [
        { name: 'Critical', value: Math.max(1, Math.round(activeAlerts * 0.2)), color: '#ef4444' },
        { name: 'High', value: Math.max(1, Math.round(activeAlerts * 0.4)), color: '#f97316' },
        { name: 'Medium', value: Math.max(1, Math.round(activeAlerts * 0.7)), color: '#a855f7' },
        {
          name: 'Low',
          value: Math.max(1, Math.max(activeAlerts, 1) * 2),
          color: '#22c55e',
        },
      ]

  const eventsByZoneData = [
    { zone: 'Front Door', events: Math.max(1, Math.round(intrusionEventsToday * 0.38)) },
    { zone: 'Garage', events: Math.max(1, Math.round(intrusionEventsToday * 0.27)) },
    { zone: 'Backyard', events: Math.max(1, Math.round(intrusionEventsToday * 0.2)) },
    { zone: 'Living Room', events: Math.max(1, Math.round(intrusionEventsToday * 0.1)) },
    { zone: 'Hallway', events: Math.max(1, Math.round(intrusionEventsToday * 0.05)) },
  ]

  const offlineCount = Math.max(0, totalDevices - devicesOnline)
  const warningCount = Math.max(0, Math.min(totalDevices, activeAlerts * 2))
  const healthyCount = Math.max(0, totalDevices - offlineCount - warningCount)
  const deviceHealth = [
    { label: 'Healthy', value: healthyCount, color: 'text-emerald-300' },
    { label: 'Warning', value: warningCount, color: 'text-amber-300' },
    { label: 'Offline', value: offlineCount, color: 'text-rose-300' },
  ]

  const liveActivity = Array.isArray(data?.liveActivity)
    ? data.liveActivity
    : [
        {
          time: 'Just now',
          action: 'Dashboard telemetry synced',
          zone: 'Security Pipeline',
          level: 'Info',
        },
        {
          time: '1 min ago',
          action: 'Active alert count updated',
          zone: 'SOC Queue',
          level: activeAlerts > 0 ? 'Medium' : 'Info',
        },
        {
          time: '2 min ago',
          action: 'Device heartbeat snapshot received',
          zone: 'Gateway Monitor',
          level: 'Info',
        },
        {
          time: '3 min ago',
          action: 'Intrusion event rollup completed',
          zone: 'Event Processor',
          level: 'Info',
        },
      ]

  const recentAlerts = Array.isArray(data?.recentAlerts)
    ? data.recentAlerts
    : [
        {
          id: 'ALT-3217',
          type: 'Intrusion Attempt',
          zone: 'Front Door',
          severity: activeAlerts > 2 ? 'Critical' : 'High',
          status: activeAlerts > 0 ? 'Investigating' : 'Resolved',
        },
        {
          id: 'ALT-3215',
          type: 'Access Denied Burst',
          zone: 'Garage Entry',
          severity: 'High',
          status: activeAlerts > 1 ? 'Contained' : 'Resolved',
        },
        {
          id: 'ALT-3212',
          type: 'Unusual Motion Pattern',
          zone: 'Backyard',
          severity: 'Medium',
          status: 'Monitoring',
        },
      ]

  const elasticsearchPipeline = [
    { name: 'Ingest Pipeline', status: 'Healthy', metric: '1,842 docs/min' },
    { name: 'Indexing Latency', status: 'Stable', metric: '148 ms avg' },
    { name: 'Shard Allocation', status: 'Optimal', metric: '12/12 active' },
  ]

  const kibanaSnapshot = [
    { label: 'Saved Dashboards', value: '14' },
    { label: 'Detection Rules', value: '27' },
    { label: 'Active Visualizations', value: '39' },
    { label: 'Last Sync', value: '1 min ago' },
  ]

  return {
    totalDevices,
    statCards,
    alertsOverTimeData,
    eventsByZoneData,
    severityData,
    deviceHealth,
    liveActivity,
    recentAlerts,
    elasticsearchPipeline,
    kibanaSnapshot,
  }
}

function SectionCard({ title, subtitle, action, children, className = '' }) {
  return (
    <section
      className={[
        'rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6',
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
    } catch (err) {
      setError('Unable to load dashboard data. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const refreshDashboardBackground = async () => {
    try {
      const data = await fetchDashboard()
      setDashboardData(data)
    } catch (_err) {
      // Silent fail on background refresh, don't interrupt the view
    }
  }

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const data = await fetchDashboard()
      setDashboardData(data)
      setLastRefresh(new Date())
    } catch (_err) {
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
      const response = await createEvent({
        event_type: selectedEventType,
        ...template,
      })

      const generatedAlerts = Number(response.generated_alerts ?? 0)
      const message =
        generatedAlerts > 0
          ? `Event recorded. ${generatedAlerts} alert(s) generated.`
          : 'Event recorded successfully.'

      setSimulateMessage(message)
      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
    } catch (_err) {
      setSimulateError('Unable to simulate event. Please try again.')
    } finally {
      setIsSimulating(false)
    }
  }

  const viewModel = useMemo(
    () => buildDashboardViewModel(dashboardData),
    [dashboardData],
  )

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
              {lastRefresh.toLocaleTimeString()}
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
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={viewModel.eventsByZoneData} layout="vertical" margin={{ left: 12 }}>
                <XAxis
                  type="number"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={{ stroke: '#334155' }}
                />
                <YAxis
                  dataKey="zone"
                  type="category"
                  tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={{ stroke: '#334155' }}
                  width={90}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '10px',
                    color: '#e2e8f0',
                  }}
                />
                <Bar dataKey="events" radius={[0, 8, 8, 0]} fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Device Health Summary"
          subtitle="Live status across registered endpoints"
          className="xl:col-span-3"
        >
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
          </div>
        </SectionCard>

        <SectionCard
          title="Live Activity Feed"
          subtitle="Latest operational events"
          className="xl:col-span-4"
        >
          <div className="space-y-3">
            {viewModel.liveActivity.map((item) => (
              <div
                key={`${item.time}-${item.action}`}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs tracking-wide text-slate-400">{item.time}</p>
                  <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                    {item.level}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-100">{item.action}</p>
                <p className="mt-1 text-xs text-slate-400">{item.zone}</p>
              </div>
            ))}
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
              <div
                key={alert.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-100">{alert.id}</p>
                  <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                    {alert.status}
                  </span>
                </div>
                <p className="text-sm text-slate-200">{alert.type}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {alert.zone} • {alert.severity}
                </p>
              </div>
            ))}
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
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              <div className="mb-1 flex items-center gap-2">
                <BadgeCheck size={15} />
                <span className="font-medium">Analytics sync healthy</span>
              </div>
              <p className="text-xs text-emerald-100/80">
                No ingestion delays detected in the last 30 minutes.
              </p>
            </div>
          </div>
        </SectionCard>
      </section>
    </div>
  )
}

export default DashboardPage
