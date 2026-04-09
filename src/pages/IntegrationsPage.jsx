import {
  BellRing,
  Cable,
  Camera,
  Database,
  Mail,
  PlugZap,
  Radar,
  Settings,
} from 'lucide-react'

const integrations = [
  {
    name: 'Elasticsearch',
    purpose: 'Indexes device telemetry and security events for fast query and detection workflows.',
    status: 'Connected',
    lastSync: '20 sec ago',
    health: 'Healthy',
    details: 'Cluster: home-sec-events-prod • 12 shards active',
    icon: Database,
  },
  {
    name: 'Kibana',
    purpose: 'Provides analytics visualizations and incident investigation dashboards.',
    status: 'Connected',
    lastSync: '45 sec ago',
    health: 'Healthy',
    details: 'Workspace: SOC Overview • Auto-refresh 30s',
    icon: Radar,
  },
  {
    name: 'Device Gateway',
    purpose: 'Coordinates smart home endpoints, heartbeat checks, and command relay.',
    status: 'Connected',
    lastSync: '8 sec ago',
    health: 'Stable',
    details: '48 registered devices • 44 currently online',
    icon: Cable,
  },
  {
    name: 'Notification Service',
    purpose: 'Delivers push and in-app alerts for high priority intrusion events.',
    status: 'Connected',
    lastSync: '1 min ago',
    health: 'Healthy',
    details: 'Delivery success: 98.7% over last 24h',
    icon: BellRing,
  },
  {
    name: 'Email Alerts',
    purpose: 'Sends escalation emails for unresolved incidents and operator summaries.',
    status: 'Connected',
    lastSync: '2 min ago',
    health: 'Warning',
    details: 'Fallback queue active • minor delay detected',
    icon: Mail,
  },
  {
    name: 'Camera Stream Pipeline',
    purpose: 'Processes camera frames for motion and human detection event creation.',
    status: 'Connected',
    lastSync: '14 sec ago',
    health: 'Stable',
    details: '7 streams registered • 1 low-light jitter',
    icon: Camera,
  },
  {
    name: 'Future SIEM / Webhook',
    purpose: 'Reserved for enterprise SIEM forwarding and outbound security webhook triggers.',
    status: 'Planned',
    lastSync: 'Not configured',
    health: 'Pending',
    details: 'Placeholder integration slot for next phase',
    icon: PlugZap,
  },
]

function getStatusChipClasses(status) {
  if (status === 'Connected') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (status === 'Planned') {
    return 'border-violet-500/35 bg-violet-500/10 text-violet-200'
  }

  return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
}

function getHealthChipClasses(health) {
  if (health === 'Healthy') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
  }

  if (health === 'Stable') {
    return 'border-violet-500/35 bg-violet-500/10 text-violet-200'
  }

  if (health === 'Warning') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
  }

  return 'border-slate-500/35 bg-slate-500/10 text-slate-200'
}

function IntegrationsPage() {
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

          <span className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
            <Database size={14} />
            Elasticsearch + Kibana active
          </span>
        </div>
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-violet-500/40 hover:text-violet-200"
                >
                  <Settings size={13} />
                  Configure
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
