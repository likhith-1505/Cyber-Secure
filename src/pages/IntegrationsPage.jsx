import {
  BellRing,
  Cable,
  Camera,
  Clock,
  Database,
  Mail,
  PlugZap,
  Radar,
  RefreshCw,
  Settings,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  fetchElasticIntegrationInfo,
  fetchIntegrations,
  subscribeSecurityDataChanged,
} from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { formatToIST } from '../utils/timeFormat'

function getStatusChipClasses(status) {
  if (status === 'Connected' || status === 'Operational') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (status === 'Reachable') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (status === 'Configured' || status === 'Configured (Unverified)') {
    return 'border-violet-500/35 bg-violet-500/10 text-violet-200'
  }

  if (status === 'Disconnected') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
  }

  if (status === 'Error') {
    return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
  }

  return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
}

function getHealthChipClasses(health) {
  if (health === 'Healthy' || health === 'Stable') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (health === 'Unverified') {
    return 'border-violet-500/35 bg-violet-500/10 text-violet-200'
  }

  if (health === 'Warning') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
  }

  if (health === 'Error') {
    return 'border-rose-500/35 bg-rose-500/10 text-rose-200'
  }

  return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
}

function IntegrationsPage() {
  const [integrations, setIntegrations] = useState([])
  const [elasticInfo, setElasticInfo] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)

  function normalizeIntegrations(data) {
    const iconMap = {
      BellRing,
      Cable,
      Camera,
      Database,
      Mail,
      PlugZap,
      Radar,
    }

    return data.map((integration) => ({
      name: integration.name,
      purpose: integration.purpose,
      status: integration.status,
      lastSync: integration.last_sync,
      health: integration.health,
      details: integration.details,
      icon: iconMap[integration.icon] || Database,
    }))
  }

  const loadIntegrations = async () => {
    setIsLoading(true)
    setError('')

    try {
      const [payload, elasticPayload] = await Promise.all([
        fetchIntegrations(),
        fetchElasticIntegrationInfo(),
      ])
      setIntegrations(normalizeIntegrations(payload))
      setElasticInfo(elasticPayload)
      setLastRefresh(new Date())
    } catch (_err) {
      setError('Unable to load integrations. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadIntegrations()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(loadIntegrations)
  }, [])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const [payload, elasticPayload] = await Promise.all([
        fetchIntegrations(),
        fetchElasticIntegrationInfo(),
      ])
      setIntegrations(normalizeIntegrations(payload))
      setElasticInfo(elasticPayload)
      setLastRefresh(new Date())
    } catch {
      // Silent fail on manual refresh
    } finally {
      setIsRefreshing(false)
    }
  }

  useAutoRefresh(async () => {
    try {
      const [payload, elasticPayload] = await Promise.all([
        fetchIntegrations(),
        fetchElasticIntegrationInfo(),
      ])
      setIntegrations(normalizeIntegrations(payload))
      setElasticInfo(elasticPayload)
      setLastRefresh(new Date())
    } catch {
      // Silent fail on auto-refresh
    }
  }, 12000)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="space-y-4 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-violet-500" />
          <p className="text-slate-400">Loading integrations...</p>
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
          onClick={loadIntegrations}
          className="mt-4 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/20"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Connected Integrations</h2>
            <p className="text-sm text-slate-400">
              Internal and external systems powering security telemetry, analytics, and
              incident response workflows.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              title="Refresh integrations"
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

            <span
              className={[
                'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs',
                elasticInfo?.elasticsearch_connected
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-200',
              ].join(' ')}
            >
              <Database size={14} />
              {elasticInfo?.elasticsearch_connected ? 'Elasticsearch Connected' : 'Elastic Disconnected'}
            </span>

            {elasticInfo?.kibana_url ? (
              <a
                href={elasticInfo.kibana_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-200 transition hover:bg-violet-500/20"
              >
                <Radar size={14} />
                Open Kibana (Configured)
              </a>
            ) : null}
          </div>
        </div>

        {elasticInfo ? (
          <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
              <p className="text-xs text-slate-400">Elasticsearch Index</p>
              <p className="mt-1 text-sm font-medium text-slate-100">
                {elasticInfo.elasticsearch_index || 'N/A'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
              <p className="text-xs text-slate-400">Cluster Status</p>
              <p className="mt-1 text-sm font-medium text-slate-100">
                {elasticInfo.cluster_status || 'unknown'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
              <p className="text-xs text-slate-400">Pipeline</p>
              <p className="mt-1 text-sm font-medium text-slate-100">
                {elasticInfo.index_exists ? 'Pipeline Active' : 'Waiting for Index'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
              <p className="text-xs text-slate-400">Kibana API Status</p>
              <p className="mt-1 text-sm font-medium text-slate-100">
                {elasticInfo.kibana_status || 'disconnected'}
              </p>
            </div>
          </div>
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Kibana URL configuration only means the integration is configured. Use Kibana API Status to confirm runtime reachability.
          </p>
          </>
        ) : null}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        {integrations.map((integration) => {
          const Icon = integration.icon

          return (
            <article
              key={integration.name}
              className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_10px_30px_rgba(15,23,42,0.35)]"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-2.5 text-violet-300">
                    <Icon size={17} />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-100">
                      {integration.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">{integration.details}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled
                  title="Read-only in this demo build"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-violet-500/40 hover:text-violet-200"
                >
                  <Settings size={13} />
                  Configure (Read-only)
                </button>
              </div>

              <p className="mb-4 text-sm leading-6 text-slate-300">{integration.purpose}</p>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
                  <p className="text-xs text-slate-400">Status</p>
                  <span
                    className={[
                      'mt-1 inline-flex rounded-full border px-2.5 py-1 text-xs',
                      getStatusChipClasses(integration.status),
                    ].join(' ')}
                  >
                    {integration.status}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
                  <p className="text-xs text-slate-400">Last Check</p>
                  <p className="mt-1 text-sm font-medium text-slate-100">{integration.lastSync}</p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
                  <p className="text-xs text-slate-400">Health</p>
                  <span
                    className={[
                      'mt-1 inline-flex rounded-full border px-2.5 py-1 text-xs',
                      getHealthChipClasses(integration.health),
                    ].join(' ')}
                  >
                    {integration.health}
                  </span>
                </div>
              </div>
            </article>
          )
        })}
      </section>
    </div>
  )
}

export default IntegrationsPage
