import {
  BellRing,
  Camera,
  Database,
  Gauge,
  HeartPulse,
  Link2,
  Router,
  Server,
} from 'lucide-react'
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

const connectivityTrend = [
  { time: '00:00', online: 42 },
  { time: '04:00', online: 40 },
  { time: '08:00', online: 44 },
  { time: '12:00', online: 45 },
  { time: '16:00', online: 44 },
  { time: '20:00', online: 43 },
  { time: '23:00', online: 44 },
]

const ingestionTrend = [
  { time: '00:00', events: 5200 },
  { time: '04:00', events: 4900 },
  { time: '08:00', events: 7100 },
  { time: '12:00', events: 8800 },
  { time: '16:00', events: 9300 },
  { time: '20:00', events: 7800 },
  { time: '23:00', events: 6400 },
]

const healthPanels = [
  {
    title: 'Device Connectivity Status',
    icon: Link2,
    status: 'Healthy',
    uptime: '99.94%',
    primaryMetric: '44 / 48 devices online',
    secondaryMetric: '2 intermittent, 2 offline',
  },
  {
    title: 'Event Ingestion Health',
    icon: HeartPulse,
    status: 'Stable',
    uptime: '99.88%',
    primaryMetric: '8,420 events/min average',
    secondaryMetric: 'Queue depth: 0.8%',
  },
  {
    title: 'Elasticsearch Indexing Status',
    icon: Database,
    status: 'Healthy',
    uptime: '99.96%',
    primaryMetric: 'Index latency: 142 ms',
    secondaryMetric: '12 shards active',
  },
  {
    title: 'Kibana Sync/Availability Status',
    icon: Server,
    status: 'Operational',
    uptime: '99.91%',
    primaryMetric: 'Dashboard sync: every 30 sec',
    secondaryMetric: 'Refresh delay: 1.2 sec',
  },
  {
    title: 'Gateway Health',
    icon: Router,
    status: 'Warning',
    uptime: '99.31%',
    primaryMetric: 'CPU burst up to 76%',
    secondaryMetric: 'Memory steady at 61%',
  },
  {
    title: 'Camera Stream Health',
    icon: Camera,
    status: 'Stable',
    uptime: '99.42%',
    primaryMetric: '6 / 7 streams healthy',
    secondaryMetric: '1 stream low-light jitter',
  },
  {
    title: 'Notification Delivery Status',
    icon: BellRing,
    status: 'Healthy',
    uptime: '99.98%',
    primaryMetric: 'Push delivery: 98.7%',
    secondaryMetric: 'Email fallback active',
  },
]

const operationalIncidents = [
  {
    time: '13:51',
    incident: 'Garage Door Sensor heartbeat timeout',
    impact: 'Device reported offline for 3 min',
    state: 'Resolved',
  },
  {
    time: '12:08',
    incident: 'Elasticsearch ingestion delay burst',
    impact: 'Indexing latency peaked at 680 ms',
    state: 'Mitigated',
  },
  {
    time: '09:33',
    incident: 'Backyard camera stream frame jitter',
    impact: 'Reduced FPS under low-bandwidth condition',
    state: 'Monitoring',
  },
  {
    time: '07:14',
    incident: 'Gateway auth service restart',
    impact: 'One-minute control-plane recovery window',
    state: 'Resolved',
  },
]

function getStatusBadgeClasses(status) {
  if (status === 'Healthy' || status === 'Operational' || status === 'Stable') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (status === 'Warning' || status === 'Monitoring') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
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
  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Platform Uptime</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">99.92%</p>
          <p className="mt-1 text-xs text-slate-400">Last 30 days</p>
        </article>
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Service Checks</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">87 / 90</p>
          <p className="mt-1 text-xs text-slate-400">3 degraded checks</p>
        </article>
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Critical Incidents</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">1</p>
          <p className="mt-1 text-xs text-slate-400">In the last 24 hours</p>
        </article>
        <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Mean Recovery Time</p>
          <p className="mt-2 text-2xl font-semibold text-slate-100">4m 18s</p>
          <p className="mt-1 text-xs text-slate-400">Rolling 7-day average</p>
        </article>
      </section>

      <section className="grid gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Device Connectivity Trend</h2>
              <p className="mt-1 text-sm text-slate-400">Online device count over 24h</p>
            </div>
            <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
              Live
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
              Stable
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
