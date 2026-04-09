import { useMemo, useState } from 'react'
import { Camera, Cpu, Radio, Router, ShieldCheck, Siren, WifiOff } from 'lucide-react'

const deviceTypes = [
  'All',
  'Camera',
  'Motion Sensor',
  'Smart Lock',
  'Door Sensor',
  'Gateway',
  'Collector',
]

const statusFilters = ['All', 'Online', 'Offline']
const securityFilters = ['All', 'Secure', 'Warning', 'Critical']

const devices = [
  {
    id: 'DEV-1001',
    name: 'Front Door Camera',
    type: 'Camera',
    location: 'Front Door',
    status: 'Online',
    lastSeen: '10 sec ago',
    securityState: 'Secure',
    battery: 92,
    signal: 88,
    health: 94,
    telemetryState: 'Indexed',
  },
  {
    id: 'DEV-1002',
    name: 'Living Room Motion Sensor',
    type: 'Motion Sensor',
    location: 'Living Room',
    status: 'Online',
    lastSeen: '27 sec ago',
    securityState: 'Secure',
    battery: 81,
    signal: 77,
    health: 87,
    telemetryState: 'Indexed',
  },
  {
    id: 'DEV-1003',
    name: 'Backyard Camera',
    type: 'Camera',
    location: 'Backyard',
    status: 'Online',
    lastSeen: '15 sec ago',
    securityState: 'Warning',
    battery: 69,
    signal: 71,
    health: 72,
    telemetryState: 'Delayed',
  },
  {
    id: 'DEV-1004',
    name: 'Main Door Smart Lock',
    type: 'Smart Lock',
    location: 'Main Door',
    status: 'Online',
    lastSeen: '31 sec ago',
    securityState: 'Warning',
    battery: 54,
    signal: 79,
    health: 74,
    telemetryState: 'Indexed',
  },
  {
    id: 'DEV-1005',
    name: 'Garage Door Sensor',
    type: 'Door Sensor',
    location: 'Garage',
    status: 'Offline',
    lastSeen: '8 min ago',
    securityState: 'Critical',
    battery: 13,
    signal: 0,
    health: 25,
    telemetryState: 'Paused',
  },
  {
    id: 'DEV-1006',
    name: 'Home Security Gateway',
    type: 'Gateway',
    location: 'Utility Closet',
    status: 'Online',
    lastSeen: '4 sec ago',
    securityState: 'Secure',
    battery: null,
    signal: 96,
    health: 93,
    telemetryState: 'Indexed',
  },
  {
    id: 'DEV-1007',
    name: 'Bedroom Motion Sensor',
    type: 'Motion Sensor',
    location: 'Bedroom',
    status: 'Online',
    lastSeen: '41 sec ago',
    securityState: 'Secure',
    battery: 76,
    signal: 84,
    health: 89,
    telemetryState: 'Indexed',
  },
  {
    id: 'DEV-1008',
    name: 'Edge Event Collector',
    type: 'Collector',
    location: 'Networking Rack',
    status: 'Online',
    lastSeen: '6 sec ago',
    securityState: 'Secure',
    battery: null,
    signal: 91,
    health: 95,
    telemetryState: 'Indexed',
  },
]

function getTypeIcon(type) {
  switch (type) {
    case 'Camera':
      return Camera
    case 'Gateway':
      return Router
    case 'Collector':
      return Cpu
    default:
      return Radio
  }
}

function getPillClasses(value, category) {
  if (category === 'status') {
    return value === 'Online'
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
      : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
  }

  if (category === 'security') {
    if (value === 'Secure') return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
    if (value === 'Warning') return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
    return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
  }

  if (value === 'Indexed') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  if (value === 'Delayed') return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
  return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
}

function MetricBar({ label, value, accent }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="text-slate-200">{value}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-800">
        <div
          className={`h-2 rounded-full ${accent}`}
          style={{ width: `${Math.max(6, value)}%` }}
        />
      </div>
    </div>
  )
}

function DevicesPage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [securityFilter, setSecurityFilter] = useState('All')

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase()

    return devices.filter((device) => {
      const matchesSearch =
        query.length === 0 ||
        device.name.toLowerCase().includes(query) ||
        device.location.toLowerCase().includes(query) ||
        device.id.toLowerCase().includes(query)

      const matchesType = typeFilter === 'All' || device.type === typeFilter
      const matchesStatus = statusFilter === 'All' || device.status === statusFilter
      const matchesSecurity =
        securityFilter === 'All' || device.securityState === securityFilter

      return matchesSearch && matchesType && matchesStatus && matchesSecurity
    })
  }, [search, typeFilter, statusFilter, securityFilter])

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Device Inventory</h2>
            <p className="text-sm text-slate-400">
              Monitor endpoint availability, telemetry indexing, and security posture.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
            <ShieldCheck size={14} />
            Elasticsearch + Kibana enabled
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-4">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by device, location, or ID"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-violet-500/50 placeholder:text-slate-500 focus:ring-2"
          />

          <select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            {deviceTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            {statusFilters.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          <select
            value={securityFilter}
            onChange={(event) => setSecurityFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            {securityFilters.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/55 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-[0.16em] text-slate-400">
              <tr>
                <th className="px-4 py-3">Device</th>
                <th className="px-4 py-3">Type / Location</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Security</th>
                <th className="px-4 py-3">Last Seen</th>
                <th className="px-4 py-3">Telemetry</th>
              </tr>
            </thead>
            <tbody>
              {filteredDevices.map((device) => {
                const TypeIcon = getTypeIcon(device.type)

                return (
                  <tr key={device.id} className="border-t border-slate-800/90 text-slate-200">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 text-violet-300">
                          <TypeIcon size={15} />
                        </span>
                        <div>
                          <p className="font-medium text-slate-100">{device.name}</p>
                          <p className="text-xs text-slate-400">{device.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p>{device.type}</p>
                      <p className="text-xs text-slate-400">{device.location}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={[
                          'rounded-full border px-2.5 py-1 text-xs',
                          getPillClasses(device.status, 'status'),
                        ].join(' ')}
                      >
                        {device.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={[
                          'rounded-full border px-2.5 py-1 text-xs',
                          getPillClasses(device.securityState, 'security'),
                        ].join(' ')}
                      >
                        {device.securityState}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">{device.lastSeen}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={[
                          'rounded-full border px-2.5 py-1 text-xs',
                          getPillClasses(device.telemetryState, 'telemetry'),
                        ].join(' ')}
                      >
                        {device.telemetryState}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {filteredDevices.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            No devices match your current filters.
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        {filteredDevices.map((device) => (
          <article
            key={`${device.id}-metrics`}
            className="rounded-2xl border border-slate-800 bg-slate-900/55 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-slate-100">{device.name}</p>
                <p className="text-xs text-slate-400">
                  {device.type} • {device.location}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                {device.status === 'Online' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <ShieldCheck size={13} />
                    Online
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <WifiOff size={13} />
                    Offline
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {device.battery !== null ? (
                <MetricBar
                  label="Battery"
                  value={device.battery}
                  accent={device.battery > 25 ? 'bg-violet-500' : 'bg-rose-500'}
                />
              ) : (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
                  Battery: External power source
                </div>
              )}

              <MetricBar
                label="Signal Strength"
                value={device.signal}
                accent={device.signal > 40 ? 'bg-violet-500' : 'bg-amber-500'}
              />

              <MetricBar
                label="Health Indicator"
                value={device.health}
                accent={device.health > 60 ? 'bg-emerald-500' : 'bg-amber-500'}
              />
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}

export default DevicesPage
