import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Database,
  DoorClosed,
  House,
  Radar,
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

const statCards = [
  {
    title: 'Total Devices',
    value: '48',
    delta: '+2 this week',
    icon: House,
  },
  {
    title: 'Devices Online',
    value: '44',
    delta: '91.7% availability',
    icon: Wifi,
  },
  {
    title: 'Active Alerts',
    value: '3',
    delta: '-2 since 09:00',
    icon: AlertTriangle,
  },
  {
    title: 'Intrusion Events Today',
    value: '17',
    delta: 'Peak at 02:00',
    icon: Radar,
  },
  {
    title: 'Failed Access Attempts',
    value: '26',
    delta: '8 badge mismatches',
    icon: DoorClosed,
  },
  {
    title: 'Security Score',
    value: '94 / 100',
    delta: 'Excellent posture',
    icon: Shield,
  },
]

const alertsOverTimeData = [
  { hour: '00:00', alerts: 2 },
  { hour: '02:00', alerts: 6 },
  { hour: '04:00', alerts: 4 },
  { hour: '06:00', alerts: 3 },
  { hour: '08:00', alerts: 5 },
  { hour: '10:00', alerts: 4 },
  { hour: '12:00', alerts: 2 },
  { hour: '14:00', alerts: 3 },
  { hour: '16:00', alerts: 2 },
  { hour: '18:00', alerts: 4 },
  { hour: '20:00', alerts: 3 },
  { hour: '22:00', alerts: 1 },
]

const eventsByZoneData = [
  { zone: 'Front Door', events: 9 },
  { zone: 'Garage', events: 6 },
  { zone: 'Backyard', events: 5 },
  { zone: 'Living Room', events: 3 },
  { zone: 'Hallway', events: 2 },
]

const severityData = [
  { name: 'Critical', value: 2, color: '#ef4444' },
  { name: 'High', value: 5, color: '#f97316' },
  { name: 'Medium', value: 7, color: '#a855f7' },
  { name: 'Low', value: 12, color: '#22c55e' },
]

const deviceHealth = [
  { label: 'Healthy', value: 39, color: 'text-emerald-300' },
  { label: 'Warning', value: 6, color: 'text-amber-300' },
  { label: 'Offline', value: 3, color: 'text-rose-300' },
]

const liveActivity = [
  {
    time: '13:42:11',
    action: 'Motion anomaly detected',
    zone: 'Backyard Camera 02',
    level: 'Medium',
  },
  {
    time: '13:38:59',
    action: 'Door lock challenge failed',
    zone: 'Garage Entry',
    level: 'High',
  },
  {
    time: '13:35:24',
    action: 'Device heartbeat restored',
    zone: 'Hallway Sensor',
    level: 'Info',
  },
  {
    time: '13:33:01',
    action: 'Geofence mode switched to armed',
    zone: 'Home Policy',
    level: 'Info',
  },
]

const recentAlerts = [
  {
    id: 'ALT-3217',
    type: 'Intrusion Attempt',
    zone: 'Front Door',
    severity: 'Critical',
    status: 'Investigating',
  },
  {
    id: 'ALT-3215',
    type: 'Access Denied Burst',
    zone: 'Garage Entry',
    severity: 'High',
    status: 'Contained',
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
  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {statCards.map((card) => {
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
              <LineChart data={alertsOverTimeData}>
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
                  data={severityData}
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={92}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {severityData.map((entry) => (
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
            {severityData.map((item) => (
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
              <BarChart data={eventsByZoneData} layout="vertical" margin={{ left: 12 }}>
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
            {deviceHealth.map((item) => (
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
                    style={{ width: `${Math.max(8, (item.value / 48) * 100)}%` }}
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
            {liveActivity.map((item) => (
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
            {recentAlerts.map((alert) => (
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
            {elasticsearchPipeline.map((item) => (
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
            {kibanaSnapshot.map((item) => (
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
