import { useEffect, useMemo, useState } from 'react'
import { Camera, Clock, Cpu, Radio, RefreshCw, Router, ShieldCheck, WifiOff } from 'lucide-react'
import { fetchDevices, subscribeSecurityDataChanged } from '../services/api'
import { getAlertSeverityBadgeClasses } from '../utils/alertStyles'
import { formatToIST } from '../utils/timeFormat'
import { useAutoRefresh } from '../hooks/useAutoRefresh'

const DEVICE_ONLINE_WINDOW_MS = 30 * 1000
const DEVICE_UNSTABLE_WINDOW_MS = 90 * 1000
const DEVICE_NEW_WINDOW_MS = 30 * 60 * 1000

function deriveDeviceStatus(device) {
  const backendStatus = String(device.health_status || device.status || '').toLowerCase()
  if (backendStatus === 'online') return 'Online'
  if (backendStatus === 'unstable') return 'Unstable'
  if (backendStatus === 'offline') return 'Offline'

  const totalEvents = Number(device.total_events || 0)
  const totalAlerts = Number(device.total_alerts || 0)
  const hasActivity = totalEvents > 0 || totalAlerts > 0

  const parsedLastSeen = device.last_seen_timestamp ? new Date(device.last_seen_timestamp) : null
  const hasValidTimestamp =
    parsedLastSeen instanceof Date && !Number.isNaN(parsedLastSeen.getTime())

  if (hasValidTimestamp) {
    const ageMs = Math.max(0, Date.now() - parsedLastSeen.getTime())
    if (ageMs < DEVICE_ONLINE_WINDOW_MS) return 'Online'
    if (ageMs <= DEVICE_UNSTABLE_WINDOW_MS) return 'Unstable'
    return 'Offline'
  }

  if (!hasActivity) {
    return 'Unknown'
  }

  return 'Unknown'
}

function normalizeDevices(data) {
  return data.map((device) => ({
    id: device.device_id || device.id,
    name: device.device_name || device.name,
    type: device.device_type || device.type || 'Unknown',
    sourceType: device.source_type || device.device_type || device.type || 'Unknown',
    sensorType: device.sensor_type || null,
    location: device.room_location || device.location || 'Unknown',
    status: deriveDeviceStatus(device),
    lastSeen: formatToIST(device.last_seen_timestamp || device.last_seen),
    lastSeenTimestamp: device.last_seen_timestamp || null,
    securityState: device.security_status || device.security_state || 'Unknown',
    battery: device.battery,
    signal: typeof device.signal === 'number' ? device.signal : null,
    health: typeof device.health === 'number' ? device.health : null,
    telemetryState: device.telemetry_status || device.telemetry_state || 'No Data',
    indexingStatus: device.indexing_status || device.telemetry_status || 'No Data',
    totalEvents: Number(device.total_events || 0),
    totalAlerts: Number(device.total_alerts || 0),
    latestSeveritySeen: device.latest_severity_seen || 'Unknown',
    isTrusted: Boolean(device.is_trusted),
    isActive: Boolean(device.is_active ?? true),
    createdAt: device.created_at ? new Date(device.created_at) : null,
    isNewlyRegistered:
      Number(device.total_events || 0) === 0 &&
      Boolean(device.created_at) &&
      !Number.isNaN(new Date(device.created_at).getTime()) &&
      Date.now() - new Date(device.created_at).getTime() <= DEVICE_NEW_WINDOW_MS,
  }))
}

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
    if (value === 'Online') {
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
    }
    if (value === 'Offline') {
      return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
    }
    if (value === 'Unstable') {
      return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
    }
    return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
  }

  if (category === 'security') {
    if (value === 'Secure') return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
    if (value === 'Warning') return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
    if (value === 'Investigating') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
    if (value === 'Intrusion') return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
    return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
  }

  if (category === 'severity') {
    return getAlertSeverityBadgeClasses(value)
  }

  if (value === 'Indexed') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  if (value === 'Delayed') return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
  if (value === 'Failed') return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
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
  const [devices, setDevices] = useState([])
  const [meta, setMeta] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [securityFilter, setSecurityFilter] = useState('All')
  const [lastRefresh, setLastRefresh] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const loadDevices = async () => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetchDevices()
      setDevices(normalizeDevices(response.devices || []))
      setMeta(response.meta || {})
      setLastRefresh(new Date())
    } catch {
      setError('Unable to load devices data. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadDevices()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(loadDevices)
  }, [])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const response = await fetchDevices()
      setDevices(normalizeDevices(response.devices || []))
      setMeta(response.meta || {})
      setLastRefresh(new Date())
    } catch {
      // Silent fail on manual refresh
    } finally {
      setIsRefreshing(false)
    }
  }

  useAutoRefresh(async () => {
    try {
      const response = await fetchDevices()
      setDevices(normalizeDevices(response.devices || []))
      setMeta(response.meta || {})
      setLastRefresh(new Date())
    } catch {
      // Silent fail on auto-refresh
    }
  }, 12000)

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase()

    return devices.filter((device) => {
      const matchesSearch =
        query.length === 0 ||
        device.name.toLowerCase().includes(query) ||
        device.location.toLowerCase().includes(query) ||
        device.id.toLowerCase().includes(query) ||
        device.type.toLowerCase().includes(query) ||
        device.sourceType.toLowerCase().includes(query)

      const matchesType = typeFilter === 'All' || device.type === typeFilter
      const matchesStatus = statusFilter === 'All' || device.status === statusFilter
      const matchesSecurity =
        securityFilter === 'All' || device.securityState === securityFilter

      return matchesSearch && matchesType && matchesStatus && matchesSecurity
    })
  }, [devices, search, typeFilter, statusFilter, securityFilter])

  const typeOptions = useMemo(() => {
    const values = new Set(devices.map((device) => device.type).filter(Boolean))
    return ['All', ...Array.from(values).sort()]
  }, [devices])

  const statusFilters = ['All', 'Online', 'Unstable', 'Offline', 'Unknown']

  const securityOptions = useMemo(() => {
    const values = new Set(devices.map((device) => device.securityState).filter(Boolean))
    return ['All', ...Array.from(values).sort()]
  }, [devices])

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="flex items-center gap-3 text-slate-300">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
          <p className="text-sm">Loading devices data...</p>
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
          onClick={loadDevices}
          className="mt-3 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-200 hover:bg-violet-500/20"
        >
          Retry
        </button>
      </section>
    )
  }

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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              title="Refresh devices"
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
            <div className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
              <ShieldCheck size={14} />
              {meta.elasticsearch_connected
                ? 'Elasticsearch connected'
                : 'Elasticsearch disconnected'}
              {' • '}
              {meta.kibana_configured ? 'Kibana configured' : 'Kibana not configured'}
            </div>
          </div>
        </div>

        <p className="mb-4 text-xs text-slate-400">
          Last indexed event:{' '}
          <span className="text-slate-300">{formatToIST(meta.last_indexed_event_timestamp)}</span>
        </p>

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
            {typeOptions.map((type) => (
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
            {securityOptions.map((state) => (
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-xs text-slate-400">{device.id}</p>
                            {device.isTrusted ? (
                              <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-200">
                                Trusted
                              </span>
                            ) : null}
                            {device.isNewlyRegistered ? (
                              <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-200">
                                New
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p>{device.type}</p>
                      <p className="text-xs text-slate-400">
                        {device.location}
                        {device.sensorType ? ` • ${device.sensorType}` : ''}
                      </p>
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
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={[
                            'rounded-full border px-2.5 py-1 text-xs',
                            getPillClasses(device.telemetryState, 'telemetry'),
                          ].join(' ')}
                        >
                          {device.telemetryState}
                        </span>
                        <span className="text-xs text-slate-400">
                          Events {device.totalEvents} • Alerts {device.totalAlerts}
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {filteredDevices.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            {devices.length === 0
              ? 'No device records found yet. Devices will appear when telemetry is received.'
              : 'No devices match your current filters.'}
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
                  {device.type} • {device.location} • {device.sourceType}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                {device.status === 'Online' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <ShieldCheck size={13} />
                    Online
                  </span>
                ) : device.status === 'Offline' ? (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <WifiOff size={13} />
                    Offline
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <Radio size={13} />
                    Unknown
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

              {device.signal !== null ? (
                <MetricBar
                  label="Signal Strength"
                  value={device.signal}
                  accent={device.signal > 40 ? 'bg-violet-500' : 'bg-amber-500'}
                />
              ) : (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
                  Signal strength unavailable
                </div>
              )}

              {device.health !== null ? (
                <MetricBar
                  label="Health Indicator"
                  value={device.health}
                  accent={device.health > 60 ? 'bg-emerald-500' : 'bg-amber-500'}
                />
              ) : (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
                  Health indicator unavailable
                </div>
              )}

              {device.signal === null || device.health === null ? (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
                  Signal/health metrics unavailable for inferred device records.
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={[
                    'rounded-full border px-2.5 py-1 text-xs',
                    getPillClasses(device.latestSeveritySeen, 'severity'),
                  ].join(' ')}
                >
                  Latest severity: {device.latestSeveritySeen}
                </span>
                <span className="text-xs text-slate-400">Last seen {device.lastSeen}</span>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}

export default DevicesPage
