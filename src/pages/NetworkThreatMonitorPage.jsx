import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Clock,
  Network,
  RefreshCw,
  ShieldAlert,
  ShieldX,
} from 'lucide-react'
import { fetchNetworkThreatMonitor, subscribeSecurityDataChanged } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { formatToIST } from '../utils/timeFormat'

function NetworkThreatMonitorPage() {
  const [data, setData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [lastRefresh, setLastRefresh] = useState(null)

  const loadThreats = async () => {
    setIsLoading(true)
    setError('')
    try {
      const payload = await fetchNetworkThreatMonitor()
      setData(payload)
      setLastRefresh(new Date())
    } catch (err) {
      setError(err?.message || 'Unable to load network threat monitor data.')
    } finally {
      setIsLoading(false)
    }
  }

  const refreshThreats = async () => {
    setIsRefreshing(true)
    try {
      const payload = await fetchNetworkThreatMonitor()
      setData(payload)
      setLastRefresh(new Date())
    } catch {
      // Silent fail on refresh action.
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    loadThreats()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(() => {
      refreshThreats()
    })
  }, [])

  useAutoRefresh(async () => {
    try {
      const payload = await fetchNetworkThreatMonitor()
      setData(payload)
      setLastRefresh(new Date())
    } catch {
      // Silent auto refresh fail.
    }
  }, 12000)

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="flex items-center gap-3 text-slate-300">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
          <p className="text-sm">Loading network threat monitor...</p>
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <p className="text-sm text-rose-300">{error}</p>
        <button
          type="button"
          onClick={loadThreats}
          className="mt-3 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-200 hover:bg-violet-500/20"
        >
          Retry
        </button>
      </section>
    )
  }

  const suspicious = data?.suspicious_unknown_devices || []
  const quarantined = data?.blocked_or_quarantined_devices || []
  const latestEvent = data?.latest_network_security_event || null
  const policy = data?.quarantine_policy || null

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-slate-950 via-violet-950/35 to-slate-900 p-6 shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_22px_50px_rgba(2,6,23,0.55)]">
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-12 h-56 w-56 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-violet-100">Network Threat Monitor</h1>
            <p className="mt-1 text-sm text-slate-300">
              Authentication abuse, unknown sources, and quarantine state at a glance.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshThreats}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm text-violet-100 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              {isRefreshing ? 'Refreshing' : 'Refresh'}
            </button>

            {lastRefresh ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/55 px-3 py-2 text-xs text-slate-300">
                <Clock size={12} />
                Last updated {formatToIST(lastRefresh)}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Failed Auth Today</p>
          <p className="mt-2 text-2xl font-semibold text-violet-100">
            {Number(data?.failed_auth_attempts_today || 0)}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Suspicious Sources</p>
          <p className="mt-2 text-2xl font-semibold text-violet-100">{suspicious.length}</p>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Quarantined Devices</p>
          <p className="mt-2 text-2xl font-semibold text-violet-100">{quarantined.length}</p>
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Latest Security Event</p>
          <p className="mt-2 text-sm font-semibold text-violet-100">
            {latestEvent?.event_type || 'No event yet'}
          </p>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5">
          <div className="mb-3 flex items-center gap-2 text-slate-100">
            <Network size={15} className="text-violet-300" />
            <h2 className="text-base font-semibold">Suspicious / Unknown Devices</h2>
          </div>

          {suspicious.length === 0 ? (
            <p className="text-sm text-slate-400">No suspicious devices detected today.</p>
          ) : (
            <div className="space-y-2">
              {suspicious.map((item) => (
                <div
                  key={item.identifier}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-100">{item.identifier}</p>
                    <span className="rounded-full border border-violet-500/35 bg-violet-500/10 px-2 py-0.5 text-xs text-violet-200">
                      {item.attempts_today} attempt(s)
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Reason: {item.latest_reason} | Failure window count: {item.latest_failure_count}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Last seen: {item.latest_seen ? formatToIST(item.latest_seen) : 'n/a'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5">
          <div className="mb-3 flex items-center gap-2 text-slate-100">
            <ShieldX size={15} className="text-violet-300" />
            <h2 className="text-base font-semibold">Blocked / Quarantined Devices</h2>
          </div>

          {quarantined.length === 0 ? (
            <p className="text-sm text-slate-400">No active quarantines right now.</p>
          ) : (
            <div className="space-y-2">
              {quarantined.map((item) => (
                <div
                  key={item.identifier}
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2"
                >
                  <p className="text-sm font-medium text-rose-100">{item.identifier}</p>
                  <p className="mt-1 text-xs text-rose-200">
                    Quarantine remaining: {item.seconds_remaining}s
                  </p>
                </div>
              ))}
            </div>
          )}

          {policy ? (
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-400">
              Policy: quarantine after {policy.trigger_after_failures} failures in {policy.window_seconds}s,
              hold for {policy.quarantine_seconds}s.
            </div>
          ) : null}
        </article>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5">
        <div className="mb-3 flex items-center gap-2 text-slate-100">
          <ShieldAlert size={15} className="text-violet-300" />
          <h2 className="text-base font-semibold">Latest Network-Security Event</h2>
        </div>

        {latestEvent ? (
          <div className="grid gap-2 text-sm text-slate-300 md:grid-cols-2 xl:grid-cols-3">
            <p>Event ID: <span className="text-violet-100">{latestEvent.event_id}</span></p>
            <p>Type: <span className="text-violet-100">{latestEvent.event_type}</span></p>
            <p>Severity: <span className="text-violet-100">{latestEvent.severity}</span></p>
            <p>Source: <span className="text-violet-100">{latestEvent.source}</span></p>
            <p>Location: <span className="text-violet-100">{latestEvent.location}</span></p>
            <p>Time: <span className="text-violet-100">{latestEvent.timestamp ? formatToIST(latestEvent.timestamp) : 'n/a'}</span></p>
            <p className="md:col-span-2 xl:col-span-3">Action: <span className="text-violet-100">{latestEvent.action_taken}</span></p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm text-slate-400">
            No network-security events recorded yet.
          </div>
        )}

        <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          <AlertTriangle size={13} />
          Trigger unknown device or wrong key attempts to generate live network-security activity.
        </div>
      </section>
    </div>
  )
}

export default NetworkThreatMonitorPage