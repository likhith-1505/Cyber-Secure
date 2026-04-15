import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertOctagon, Clock, Database, Lock, Radar, RefreshCw, Search, ShieldAlert, Video } from 'lucide-react'
import { fetchAlerts, notifySecurityDataChanged, subscribeSecurityDataChanged, updateAlertStatus } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { getAlertSeverityBadgeClasses, getAlertStatusBadgeClasses } from '../utils/alertStyles'
import { formatToIST } from '../utils/timeFormat'
import { useSearchParams } from 'react-router-dom'

const severityFilters = ['All', 'Critical', 'High', 'Medium', 'Low']
const statusFilters = ['All', 'Open', 'Investigating', 'Resolved']
const sourceTypeFilters = ['All', 'Camera', 'Lock', 'Gateway', 'Sensor', 'Elasticsearch']

function normalizeAlerts(data) {
  return data.map((alert) => ({
    id: alert.id,
    title: alert.title,
    severity: alert.severity,
    sourceDevice: alert.source_device,
    sourceType: alert.source_type,
    timestamp: alert.timestamp,
    location: alert.location,
    status: alert.status,
  }))
}

function getSourceIcon(type) {
  switch (type) {
    case 'Camera':
      return Video
    case 'Lock':
      return Lock
    case 'Gateway':
      return Radar
    case 'Elasticsearch':
      return Database
    default:
      return ShieldAlert
  }
}

function OverviewCard({ label, value, accent }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
      <p className="text-xs uppercase tracking-[0.17em] text-slate-400">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${accent}`}>{value}</p>
    </article>
  )
}

function AlertsPage() {
  const [searchParams] = useSearchParams()
  const [alerts, setAlerts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [statusError, setStatusError] = useState('')
  const [savingAlertId, setSavingAlertId] = useState('')
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [sourceTypeFilter, setSourceTypeFilter] = useState('All')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)
  const [highlightedAlertId, setHighlightedAlertId] = useState('')
  const targetAlertAppliedRef = useRef(false)
  const alertRowRefs = useRef({})

  const targetAlertId = (searchParams.get('alert') || '').trim()

  const loadAlerts = async () => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetchAlerts()
      setAlerts(normalizeAlerts(response))
      setLastRefresh(new Date())
    } catch {
      setError('Unable to load alerts data. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadAlerts()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(loadAlerts)
  }, [])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const response = await fetchAlerts()
      setAlerts(normalizeAlerts(response))
      setLastRefresh(new Date())
    } catch {
      // Silent fail on manual refresh
    } finally {
      setIsRefreshing(false)
    }
  }

  // Auto-refresh every 12 seconds
  useAutoRefresh(async () => {
    try {
      const response = await fetchAlerts()
      setAlerts(normalizeAlerts(response))
      setLastRefresh(new Date())
    } catch {
      // Silent fail on auto-refresh
    }
  }, 12000)

  const handleStatusChange = (alertId, status) => {
    setAlerts((currentAlerts) =>
      currentAlerts.map((alert) =>
        alert.id === alertId ? { ...alert, status } : alert,
      ),
    )
  }

  const saveAlertStatus = async (alert) => {
    const previous = alerts.find((item) => item.id === alert.id)
    setSavingAlertId(alert.id)
    setStatusMessage('')
    setStatusError('')

    try {
      await updateAlertStatus(alert.id, alert.status)
      setStatusMessage(`Alert ${alert.id} updated to ${alert.status}.`)
      notifySecurityDataChanged()
      window.dispatchEvent(new CustomEvent('security-event-created'))
    } catch {
      if (previous) {
        setAlerts((currentAlerts) =>
          currentAlerts.map((item) =>
            item.id === previous.id ? { ...item, status: previous.status } : item,
          ),
        )
      }
      setStatusError(`Unable to update alert ${alert.id}. Please try again.`)
    } finally {
      setSavingAlertId('')
    }
  }

  const filteredAlerts = useMemo(() => {
    const query = search.trim().toLowerCase()

    return alerts.filter((alert) => {
      const matchesSearch =
        query.length === 0 ||
        alert.title.toLowerCase().includes(query) ||
        alert.sourceDevice.toLowerCase().includes(query) ||
        alert.location.toLowerCase().includes(query) ||
        alert.id.toLowerCase().includes(query)

      const matchesSeverity =
        severityFilter === 'All' || alert.severity === severityFilter
      const matchesStatus = statusFilter === 'All' || alert.status === statusFilter
      const matchesSourceType =
        sourceTypeFilter === 'All' || alert.sourceType === sourceTypeFilter

      return matchesSearch && matchesSeverity && matchesStatus && matchesSourceType
    })
  }, [alerts, search, severityFilter, statusFilter, sourceTypeFilter])

  const openCount = filteredAlerts.filter((alert) => alert.status === 'Open').length
  const investigatingCount = filteredAlerts.filter(
    (alert) => alert.status === 'Investigating',
  ).length
  const criticalCount = filteredAlerts.filter((alert) => alert.severity === 'Critical').length

  useEffect(() => {
    if (!targetAlertId || targetAlertAppliedRef.current) {
      return
    }

    setSearch(targetAlertId)
    setSeverityFilter('All')
    setStatusFilter('All')
    setSourceTypeFilter('All')
    setHighlightedAlertId(targetAlertId)
    targetAlertAppliedRef.current = true
  }, [targetAlertId])

  useEffect(() => {
    if (!targetAlertId) {
      return
    }

    const match = filteredAlerts.find((item) => item.id === targetAlertId)
    if (!match) {
      return
    }

    const node = alertRowRefs.current[targetAlertId]
    if (!node) {
      return
    }

    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedAlertId(targetAlertId)

    const timeout = window.setTimeout(() => {
      setHighlightedAlertId((current) => (current === targetAlertId ? '' : current))
    }, 2500)

    return () => window.clearTimeout(timeout)
  }, [filteredAlerts, targetAlertId])

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="flex items-center gap-3 text-slate-300">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
          <p className="text-sm">Loading alerts data...</p>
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
          onClick={loadAlerts}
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
          <h1 className="text-2xl font-bold text-slate-100">Alerts</h1>
          <p className="mt-1 text-sm text-slate-400">Security alert triage and response center</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed"
            title="Refresh alerts"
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

      <section className="grid gap-4 sm:grid-cols-3">
        <OverviewCard label="Open Alerts" value={openCount} accent="text-rose-300" />
        <OverviewCard
          label="Investigating"
          value={investigatingCount}
          accent="text-violet-300"
        />
        <OverviewCard label="Critical" value={criticalCount} accent="text-orange-300" />
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Security Alert Center</h2>
            <p className="text-sm text-slate-400">
              Triage and monitor active threats across home devices and data pipeline.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
            <AlertOctagon size={14} />
            SOC view enabled
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-4">
          <label className="relative block">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search alerts, source, location"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2.5 pl-9 pr-3 text-sm text-slate-100 outline-none ring-violet-500/50 placeholder:text-slate-500 focus:ring-2"
            />
          </label>

          <select
            value={severityFilter}
            onChange={(event) => setSeverityFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            {severityFilters.map((severity) => (
              <option key={severity} value={severity}>
                {severity}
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
            value={sourceTypeFilter}
            onChange={(event) => setSourceTypeFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            {sourceTypeFilters.map((sourceType) => (
              <option key={sourceType} value={sourceType}>
                {sourceType}
              </option>
            ))}
          </select>
        </div>

        {statusMessage ? (
          <p className="mt-3 text-sm text-emerald-300">{statusMessage}</p>
        ) : null}
        {statusError ? <p className="mt-3 text-sm text-rose-300">{statusError}</p> : null}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/55 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-[0.16em] text-slate-400">
              <tr>
                <th className="px-4 py-3">Alert</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredAlerts.map((alert) => {
                const SourceIcon = getSourceIcon(alert.sourceType)

                return (
                  <tr
                    key={alert.id}
                    ref={(node) => {
                      if (node) {
                        alertRowRefs.current[alert.id] = node
                      }
                    }}
                    className={[
                      'border-t border-slate-800/90 text-slate-200 transition-colors',
                      highlightedAlertId === alert.id ? 'bg-violet-500/10' : '',
                    ].join(' ')}
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 text-violet-300">
                          <SourceIcon size={15} />
                        </span>
                        <div>
                          <p className="font-medium text-slate-100">{alert.title}</p>
                          <p className="text-xs text-slate-400">{alert.id}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={[
                          'rounded-full border px-2.5 py-1 text-xs',
                          getAlertSeverityBadgeClasses(alert.severity),
                        ].join(' ')}
                      >
                        {alert.severity}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <p>{alert.sourceDevice}</p>
                      <p className="text-xs text-slate-400">{alert.sourceType}</p>
                    </td>

                    <td className="px-4 py-3.5 text-slate-300">{formatToIST(alert.timestamp)}</td>
                    <td className="px-4 py-3.5 text-slate-300">{alert.location}</td>

                    <td className="px-4 py-3.5">
                      <span
                        className={[
                          'rounded-full border px-2.5 py-1 text-xs',
                          getAlertStatusBadgeClasses(alert.status),
                        ].join(' ')}
                      >
                        {alert.status}
                      </span>
                      <div className="mt-2 flex items-center gap-2">
                        <select
                          value={alert.status}
                          onChange={(event) => handleStatusChange(alert.id, event.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-950/80 px-2 py-1 text-xs text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
                        >
                          {statusFilters
                            .filter((status) => status !== 'All')
                            .map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => saveAlertStatus(alert)}
                          disabled={savingAlertId === alert.id}
                          className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200 hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {savingAlertId === alert.id ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            No alerts match your current filters.
          </div>
        ) : null}
      </section>
    </div>
  )
}

export default AlertsPage
