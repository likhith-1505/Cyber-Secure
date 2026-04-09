import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  CircleGauge,
  Database,
  ShieldAlert,
  Target,
} from 'lucide-react'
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

const summaryCards = [
  {
    title: 'Events Indexed Today',
    value: '184,220',
    trend: '+8.4% vs yesterday',
    icon: Database,
  },
  {
    title: 'Alert Escalation Rate',
    value: '18.7%',
    trend: '-2.1 pts this week',
    icon: ShieldAlert,
  },
  {
    title: 'Suspicious Device Count',
    value: '6',
    trend: '2 under active review',
    icon: AlertTriangle,
  },
  {
    title: 'Detection Accuracy',
    value: '96.2%',
    trend: 'Placeholder metric',
    icon: CircleGauge,
  },
]

const threatTrendData = [
  { day: 'Mon', threats: 22, baseline: 18 },
  { day: 'Tue', threats: 26, baseline: 19 },
  { day: 'Wed', threats: 24, baseline: 20 },
  { day: 'Thu', threats: 31, baseline: 22 },
  { day: 'Fri', threats: 28, baseline: 21 },
  { day: 'Sat', threats: 20, baseline: 17 },
  { day: 'Sun', threats: 18, baseline: 16 },
]

const eventVolumeData = [
  { hour: '00:00', volume: 5400 },
  { hour: '04:00', volume: 4700 },
  { hour: '08:00', volume: 6900 },
  { hour: '12:00', volume: 8400 },
  { hour: '16:00', volume: 9200 },
  { hour: '20:00', volume: 7600 },
  { hour: '23:00', volume: 6100 },
]

const anomalySummary = [
  {
    device: 'Garage Door Sensor',
    score: 87,
    anomaly: 'Intermittent disconnect bursts',
    status: 'Investigating',
  },
  {
    device: 'Backyard Camera',
    score: 74,
    anomaly: 'Frame dropout under low light',
    status: 'Monitoring',
  },
  {
    device: 'Main Door Smart Lock',
    score: 69,
    anomaly: 'Repeated denied access sequence',
    status: 'Investigating',
  },
  {
    device: 'Edge Event Collector',
    score: 63,
    anomaly: 'Outlier event burst pattern',
    status: 'Stable',
  },
]

const targetedZonesData = [
  { zone: 'Front Door', hits: 38 },
  { zone: 'Garage', hits: 29 },
  { zone: 'Backyard', hits: 24 },
  { zone: 'Living Room', hits: 15 },
  { zone: 'Hallway', hits: 11 },
]

const severityDistributionData = [
  { name: 'Critical', value: 9, color: '#ef4444' },
  { name: 'High', value: 21, color: '#f97316' },
  { name: 'Medium', value: 34, color: '#a855f7' },
  { name: 'Low', value: 40, color: '#22c55e' },
]

const topCategoriesData = [
  { category: 'Access Control', count: 41 },
  { category: 'Motion Analytics', count: 33 },
  { category: 'Network Anomaly', count: 25 },
  { category: 'Camera Integrity', count: 19 },
  { category: 'Pipeline Health', count: 12 },
]

const incidentSpikeTimeline = [
  {
    time: '02:14',
    title: 'Front entry intrusion spike',
    detail: '4 correlated events triggered escalation policy',
    level: 'High',
  },
  {
    time: '08:52',
    title: 'Unknown device handshake burst',
    detail: 'Gateway blocked 9 attempts from unauthorized endpoint',
    level: 'Medium',
  },
  {
    time: '13:31',
    title: 'Sensor dropout cluster',
    detail: 'Garage and hallway sensors reported intermittent heartbeat loss',
    level: 'Medium',
  },
  {
    time: '19:47',
    title: 'Repeated lock denial pattern',
    detail: 'Main lock denied 7 attempts in 11 minutes',
    level: 'High',
  },
]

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
  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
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
          title="Device Anomaly Summary"
          subtitle="Behavioral anomaly scores from detection engine"
          className="xl:col-span-6"
        >
          <div className="space-y-3">
            {anomalySummary.map((item) => (
              <div
                key={item.device}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <BrainCircuit size={14} className="text-violet-300" />
                    <p className="text-sm font-medium text-slate-100">{item.device}</p>
                  </div>
                  <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-2 py-0.5 text-xs text-violet-200">
                    Score {item.score}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{item.anomaly}</p>
                <p className="mt-1 text-xs text-slate-300">Status: {item.status}</p>
                <div className="mt-2 h-2 rounded-full bg-slate-800">
                  <div
                    className="h-2 rounded-full bg-violet-500"
                    style={{ width: `${item.score}%` }}
                  />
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
