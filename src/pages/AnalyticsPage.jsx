import {
  Activity,
  AlertTriangle,
  Clock,
  CircleGauge,
  Database,
  RefreshCw,
  ShieldAlert,
  Target,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchAnalytics, subscribeSecurityDataChanged } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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
import { formatToIST } from '../utils/timeFormat'


function SectionCard({ title, subtitle, children, className = '' }) {
  return (
    <section
      className={[
        'rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6',
        className,
      ].join(' ')}
    >
      <div className="mb-5">
        <h2 className="text-base font-semibold text-slate-100">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-slate-400">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  )
}

function AnalyticsPage() {
  const [analytics, setAnalytics] = useState({
    summary_cards: [],
    threat_trend_data: [],
    event_volume_data: [],
    anomaly_summary: [],
    targeted_zones_data: [],
    severity_distribution_data: [],
    top_categories_data: [],
    incident_spike_timeline: [],
  })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  function normalizeAnalytics(data) {
    return {
      summaryCards: data.summary_cards || [],
      threatTrendData: data.threat_trend_data || [],
      eventVolumeData: data.event_volume_data || [],
      anomalySummary: data.anomaly_summary || [],
      targetedZonesData: data.targeted_zones_data || [],
      severityDistributionData: data.severity_distribution_data || [],
      topCategoriesData: data.top_categories_data || [],
      incidentSpikeTimeline: data.incident_spike_timeline || [],
    }
  }

  const loadAnalytics = async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await fetchAnalytics()
      const normalized = normalizeAnalytics(response)
      setAnalytics(normalized)
      setLastUpdated(new Date())
    } catch {
      setError('Unable to load analytics. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadAnalytics()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(loadAnalytics)
  }, [])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const response = await fetchAnalytics()
      const normalized = normalizeAnalytics(response)
      setAnalytics(normalized)
      setLastUpdated(new Date())
    } catch {
      // Silent fail on manual refresh
    } finally {
      setIsRefreshing(false)
    }
  }

  useAutoRefresh(async () => {
    try {
      const response = await fetchAnalytics()
      const normalized = normalizeAnalytics(response)
      setAnalytics(normalized)
      setLastUpdated(new Date())
    } catch {
      // Silent fail on auto-refresh
    }
  }, 12000)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="space-y-4 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-violet-500"></div>
          <p className="text-slate-400">Loading analytics...</p>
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
          onClick={loadAnalytics}
          className="mt-4 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/20"
        >
          Retry
        </button>
      </div>
    )
  }

  const summaryCards = analytics.summaryCards
  const threatTrendData = analytics.threatTrendData
  const eventVolumeData = analytics.eventVolumeData
  const anomalySummary = analytics.anomalySummary
  const targetedZonesData = analytics.targetedZonesData
  const severityDistributionData = analytics.severityDistributionData
  const topCategoriesData = analytics.topCategoriesData
  const incidentSpikeTimeline = analytics.incidentSpikeTimeline

  return (
    <div className="space-y-6">
      {lastUpdated ? (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            title="Refresh analytics"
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
            title="Refresh analytics"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            {isRefreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon

          const iconMap = {
            Database,
            ShieldAlert,
            AlertTriangle,
            CircleGauge,
          }
          const IconComponent = iconMap[card.icon] || Database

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
                  <IconComponent size={15} />
                </span>
              </div>
              <p className="text-2xl font-semibold text-slate-100">{card.value}</p>
              <p className="mt-1 text-xs text-slate-400">{card.trend}</p>
            </article>
          )
        })}
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <SectionCard
          title="Threat Trend"
          subtitle="Observed threats vs baseline model"
          className="xl:col-span-8"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={threatTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="day"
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
                  dataKey="baseline"
                  stroke="#64748b"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="threats"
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
          title="Alert Severity Distribution"
          subtitle="Current incident mix"
          className="xl:col-span-4"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={severityDistributionData}
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={95}
                  dataKey="value"
                  paddingAngle={2}
                >
                  {severityDistributionData.map((entry) => (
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
            {severityDistributionData.map((item) => (
              <div
                key={item.name}
                className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
              >
                <p className="text-slate-400">{item.name}</p>
                <p className="font-medium text-slate-100">{item.value} alerts</p>
              </div>
            ))}
          </div>
        </SectionCard>
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <SectionCard
          title="Event Volume"
          subtitle="Telemetry events by hour"
          className="xl:col-span-5"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={eventVolumeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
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
                />
                <Area
                  type="monotone"
                  dataKey="volume"
                  stroke="#8b5cf6"
                  fill="#8b5cf6"
                  fillOpacity={0.2}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Most Targeted Zones / Rooms"
          subtitle="Top affected home areas"
          className="xl:col-span-3"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={targetedZonesData} layout="vertical" margin={{ left: 12 }}>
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
                <Bar dataKey="hits" fill="#a855f7" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Top Event Categories"
          subtitle="Most frequent analytic groups"
          className="xl:col-span-4"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topCategoriesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="category"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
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
                <Bar dataKey="count" fill="#7c3aed" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <SectionCard
          title="Device Activity Summary"
          subtitle="Real 7-day event and incident counters per device"
          className="xl:col-span-6"
        >
          <div className="space-y-3">
            {anomalySummary.map((item) => (
              <div
                key={item.device}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-100">{item.device}</p>
                  <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                    {item.status}
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <p className="text-[11px] text-slate-400">Events (7d)</p>
                    <p className="text-sm font-medium text-slate-100">{item.events}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <p className="text-[11px] text-slate-400">High</p>
                    <p className="text-sm font-medium text-amber-200">{item.high}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <p className="text-[11px] text-slate-400">Critical</p>
                    <p className="text-sm font-medium text-rose-200">{item.critical}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                    <p className="text-[11px] text-slate-400">Open Alerts</p>
                    <p className="text-sm font-medium text-violet-200">{item.open_alerts}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Timeline Of Incident Spikes"
          subtitle="Notable surge windows and responses"
          className="xl:col-span-6"
        >
          <div className="space-y-3">
            {incidentSpikeTimeline.map((item) => (
              <div
                key={`${item.time}-${item.title}`}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-1 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Activity size={14} className="text-violet-300" />
                    <p className="text-sm font-medium text-slate-100">{item.title}</p>
                  </div>
                  <span className="text-xs text-slate-400">{item.time}</span>
                </div>
                <p className="text-xs text-slate-400">{item.detail}</p>
                <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-300">
                  <Target size={12} />
                  {item.level}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </section>
    </div>
  )
}

export default AnalyticsPage
