import {
  BellRing,
  Camera,
  Clock,
  Database,
  Gauge,
  HeartPulse,
  Link2,
  RefreshCw,
  Router,
  Server,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchMonitoring, subscribeSecurityDataChanged } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatToIST } from '../utils/timeFormat'

function StatusDot({ ok }) {
  return (
    <span
      className={[
        'inline-block h-2.5 w-2.5 rounded-full',
        ok ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]' : 'bg-rose-400',
      ].join(' ')}
    />
  )
}

function ElasticPipelineStatus({ pipeline }) {
  if (!pipeline) {
    return null
  }

  const statusRows = [
    { label: 'Backend Connected', ok: Boolean(pipeline.backend_reachable) },
    { label: 'Elasticsearch Connected', ok: Boolean(pipeline.elasticsearch_reachable) },
    { label: 'Indexing Active', ok: Boolean(pipeline.indexing_active) },
    { label: 'Kibana Reachable', ok: Boolean(pipeline.kibana_reachable) },
  ]

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Elastic Pipeline Status</h2>
          <p className="mt-1 text-sm text-slate-400">
            Index: <span className="text-slate-200">{pipeline.elasticsearch_index || 'N/A'}</span>{' '}
            • Cluster: <span className="text-slate-200">{pipeline.cluster_status || 'unknown'}</span>
          </p>
          {pipeline.last_indexed_event_timestamp ? (
            <p className="mt-1 text-xs text-slate-400">
              Last indexed event: <span className="text-slate-300">{formatToIST(pipeline.last_indexed_event_timestamp)}</span>
            </p>
          ) : null}
        </div>

        {pipeline.kibana_url ? (
          <a
            href={pipeline.kibana_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-200 transition hover:bg-violet-500/20"
          >
            Open Kibana
          </a>
        ) : null}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {statusRows.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5"
          >
            <span className="text-xs text-slate-300">{item.label}</span>
            <StatusDot ok={item.ok} />
          </div>
        ))}
      </div>

      {pipeline.kibana_error ? (
        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Kibana message: {pipeline.kibana_error}
        </p>
      ) : null}

      {pipeline.error ? (
        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Elasticsearch message: {pipeline.error}
        </p>
      ) : null}
    </section>
  )
}

function getStatusBadgeClasses(status) {
  if (status === 'Healthy' || status === 'Operational' || status === 'Stable') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (status === 'Warning' || status === 'Monitoring') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
  }

  if (status === 'Connected' || status === 'Reachable') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (status === 'Configured (Unverified)' || status === 'Disconnected' || status === 'Unknown') {
    return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
  }

  if (status === 'Error') {
    return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
  }

  if (status === 'Unverified' || status === 'Not Configured' || status === 'Unknown') {
    return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
  }

  return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
}

function IncidentStateBadge({ state }) {
  const classes =
    state === 'Resolved'
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
      : state === 'Mitigated'
        ? 'border-violet-500/35 bg-violet-500/10 text-violet-200'
        : 'border-amber-500/35 bg-amber-500/10 text-amber-200'

  return <span className={`rounded-full border px-2.5 py-1 text-xs ${classes}`}>{state}</span>
}

function PanelCard({ panel }) {
  const Icon = panel.icon

  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 text-violet-300">
            <Icon size={15} />
          </span>
          <p className="text-sm font-medium text-slate-100">{panel.title}</p>
        </div>
        <span
          className={[
            'rounded-full border px-2.5 py-1 text-xs',
            getStatusBadgeClasses(panel.status),
          ].join(' ')}
        >
          {panel.status}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-400">Uptime</span>
          <span className="font-semibold text-slate-100">{panel.uptime}</span>
        </div>
        <p className="text-sm text-slate-200">{panel.primaryMetric}</p>
        <p className="text-xs text-slate-400">{panel.secondaryMetric}</p>
      </div>
    </article>
  )
}

function MonitoringPage() {
  const [monitoring, setMonitoring] = useState({
    summaryCards: [],
    connectivityTrend: [],
    ingestionTrend: [],
    healthPanels: [],
    operationalIncidents: [],
    elasticPipeline: null,
  })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  function normalizeMonitoring(data) {
    const iconMap = {
      Link2,
      HeartPulse,
      Database,
      Server,
      Router,
      Camera,
      BellRing,
    }

    return {
      summaryCards: data.summary_cards || [],
      connectivityTrend: data.connectivity_trend || [],
      ingestionTrend: data.ingestion_trend || [],
      healthPanels: (data.health_panels || []).map((panel) => ({
        title: panel.title,
        icon: iconMap[panel.icon] || Gauge,
        status: panel.status,
        uptime: panel.uptime,
        primaryMetric: panel.primary_metric,
        secondaryMetric: panel.secondary_metric,
      })),
      operationalIncidents: data.operational_incidents || [],
      elasticPipeline: data.elastic_pipeline || null,
    }
  }

  const loadMonitoring = async () => {
    setIsLoading(true)
    setError('')

    try {
      const payload = await fetchMonitoring()
      setMonitoring(normalizeMonitoring(payload))
      setLastUpdated(new Date())
    } catch {
      setError('Unable to load monitoring data. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadMonitoring()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(loadMonitoring)
  }, [])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const payload = await fetchMonitoring()
      setMonitoring(normalizeMonitoring(payload))
      setLastUpdated(new Date())
    } catch {
      // Silent fail on manual refresh
    } finally {
      setIsRefreshing(false)
    }
  }

  useAutoRefresh(async () => {
    try {
      const payload = await fetchMonitoring()
      setMonitoring(normalizeMonitoring(payload))
      setLastUpdated(new Date())
    } catch {
      // Silent fail on auto-refresh
    }
  }, 12000)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="space-y-4 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-violet-500" />
          <p className="text-slate-400">Loading monitoring data...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="text-sm text-red-200">{error}</p>
        <button
          type="button"
          onClick={loadMonitoring}
          className="mt-4 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/20"
        >
          Retry
        </button>
      </div>
    )
  }

  const {
    summaryCards,
    connectivityTrend,
    ingestionTrend,
    healthPanels,
    operationalIncidents,
    elasticPipeline,
  } = monitoring

  return (
    <div className="space-y-6">
      {lastUpdated ? (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            title="Refresh monitoring"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            {isRefreshing ? 'Refreshing' : 'Refresh'}
          </button>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
            <Clock size={12} />
            Last updated {formatToIST(lastUpdated)}
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            title="Refresh monitoring"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            {isRefreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      )}

      <ElasticPipelineStatus pipeline={elasticPipeline} />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <article
            key={card.title}
            className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]"
          >
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400">{card.title}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-100">{card.value}</p>
            <p className="mt-1 text-xs text-slate-400">{card.trend}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Device Connectivity Trend</h2>
              <p className="mt-1 text-sm text-slate-400">Online device count over 24h</p>
            </div>
            <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
              Hourly data
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={connectivityTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="time"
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
                />
                <Line
                  type="monotone"
                  dataKey="online"
                  stroke="#a855f7"
                  strokeWidth={3}
                  dot={{ r: 3, fill: '#c084fc', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#e9d5ff' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Event Ingestion Throughput</h2>
              <p className="mt-1 text-sm text-slate-400">Telemetry events per hour</p>
            </div>
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-200">
              Event-backed
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ingestionTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="time"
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
                />
                <Area
                  type="monotone"
                  dataKey="events"
                  stroke="#8b5cf6"
                  fill="#8b5cf6"
                  fillOpacity={0.22}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </section>

      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {healthPanels.map((panel) => (
          <PanelCard key={panel.title} panel={panel} />
        ))}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Gauge size={16} className="text-violet-300" />
          <h2 className="text-base font-semibold text-slate-100">Recent Operational Incidents</h2>
        </div>

        <div className="space-y-3">
          {operationalIncidents.map((item) => (
            <article
              key={`${item.time}-${item.incident}`}
              className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
            >
              <div className="mb-1 flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-100">{item.incident}</p>
                  <p className="mt-1 text-xs text-slate-400">{item.impact}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">{item.time}</span>
                  <IncidentStateBadge state={item.state} />
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default MonitoringPage
