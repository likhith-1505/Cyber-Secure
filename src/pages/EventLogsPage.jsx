import { useMemo, useState } from 'react'
import { ArrowDownAZ, ArrowUpAZ, Database, Filter, Search } from 'lucide-react'

const severityFilters = ['All', 'Critical', 'High', 'Medium', 'Low', 'Info']
const sourceTypeFilters = ['All', 'Camera', 'Sensor', 'Lock', 'Gateway', 'Elasticsearch', 'Kibana']
const pipelineFilters = ['All', 'Indexed', 'Queued', 'Delayed', 'N/A']

const eventLogs = [
  {
    id: 'LOG-9001',
    eventType: 'motion_detected',
    source: 'Living Room Motion Sensor',
    sourceType: 'Sensor',
    timestamp: '2026-04-09T14:16:31',
    severity: 'Medium',
    actionTaken: 'Alert raised in SOC queue',
    location: 'Living Room',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9002',
    eventType: 'door_opened',
    source: 'Main Door Smart Lock',
    sourceType: 'Lock',
    timestamp: '2026-04-09T14:13:04',
    severity: 'Low',
    actionTaken: 'Entry event recorded',
    location: 'Main Door',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9003',
    eventType: 'camera_human_detected',
    source: 'Front Door Camera',
    sourceType: 'Camera',
    timestamp: '2026-04-09T14:12:25',
    severity: 'High',
    actionTaken: 'Snapshot retained for review',
    location: 'Front Door',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9004',
    eventType: 'login_failed',
    source: 'Home Security Gateway',
    sourceType: 'Gateway',
    timestamp: '2026-04-09T13:58:10',
    severity: 'High',
    actionTaken: 'Rate limit applied',
    location: 'Gateway Admin',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9005',
    eventType: 'device_disconnected',
    source: 'Garage Door Sensor',
    sourceType: 'Sensor',
    timestamp: '2026-04-09T13:51:47',
    severity: 'Critical',
    actionTaken: 'Escalated to operator',
    location: 'Garage',
    pipelineStatus: 'Delayed',
  },
  {
    id: 'LOG-9006',
    eventType: 'unknown_device_attempt',
    source: 'Home Security Gateway',
    sourceType: 'Gateway',
    timestamp: '2026-04-09T13:49:03',
    severity: 'High',
    actionTaken: 'Connection blocked by policy',
    location: 'Network Segment A',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9007',
    eventType: 'lock_access_denied',
    source: 'Main Door Smart Lock',
    sourceType: 'Lock',
    timestamp: '2026-04-09T13:44:08',
    severity: 'High',
    actionTaken: 'Temporary lockout activated',
    location: 'Main Door',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9008',
    eventType: 'gateway_restart',
    source: 'Home Security Gateway',
    sourceType: 'Gateway',
    timestamp: '2026-04-09T13:30:33',
    severity: 'Info',
    actionTaken: 'Gateway services restored',
    location: 'Utility Closet',
    pipelineStatus: 'Queued',
  },
  {
    id: 'LOG-9009',
    eventType: 'event_indexed_elasticsearch',
    source: 'Security Data Pipeline',
    sourceType: 'Elasticsearch',
    timestamp: '2026-04-09T13:29:58',
    severity: 'Info',
    actionTaken: 'Document indexed to alerts-2026.04.09',
    location: 'Telemetry Cluster',
    pipelineStatus: 'Indexed',
  },
  {
    id: 'LOG-9010',
    eventType: 'kibana_dashboard_refresh',
    source: 'Kibana Workspace',
    sourceType: 'Kibana',
    timestamp: '2026-04-09T13:24:10',
    severity: 'Low',
    actionTaken: 'Visualization cache updated',
    location: 'SOC Dashboard',
    pipelineStatus: 'N/A',
  },
]

function getSeverityClasses(severity) {
  if (severity === 'Critical') return 'border-rose-500/40 bg-rose-500/10 text-rose-200'
  if (severity === 'High') return 'border-orange-500/40 bg-orange-500/10 text-orange-200'
  if (severity === 'Medium') return 'border-amber-500/40 bg-amber-500/10 text-amber-200'
  if (severity === 'Low') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  return 'border-slate-500/40 bg-slate-500/10 text-slate-200'
}

function getPipelineClasses(status) {
  if (status === 'Indexed') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  if (status === 'Queued') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  if (status === 'Delayed') return 'border-amber-500/40 bg-amber-500/10 text-amber-200'
  return 'border-slate-500/40 bg-slate-500/10 text-slate-200'
}

function formatTimestamp(value) {
  const date = new Date(value)
  return date.toLocaleString('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function EventLogsPage() {
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [sourceTypeFilter, setSourceTypeFilter] = useState('All')
  const [pipelineFilter, setPipelineFilter] = useState('All')
  const [sortDirection, setSortDirection] = useState('desc')

  const filteredLogs = useMemo(() => {
    const query = search.trim().toLowerCase()

    const filtered = eventLogs.filter((log) => {
      const matchesSearch =
        query.length === 0 ||
        log.eventType.toLowerCase().includes(query) ||
        log.source.toLowerCase().includes(query) ||
        log.location.toLowerCase().includes(query) ||
        log.id.toLowerCase().includes(query)

      const matchesSeverity = severityFilter === 'All' || log.severity === severityFilter
      const matchesSourceType =
        sourceTypeFilter === 'All' || log.sourceType === sourceTypeFilter
      const matchesPipeline = pipelineFilter === 'All' || log.pipelineStatus === pipelineFilter

      return matchesSearch && matchesSeverity && matchesSourceType && matchesPipeline
    })

    return filtered.sort((a, b) => {
      const aTime = new Date(a.timestamp).getTime()
      const bTime = new Date(b.timestamp).getTime()
      return sortDirection === 'desc' ? bTime - aTime : aTime - bTime
    })
  }, [search, severityFilter, sourceTypeFilter, pipelineFilter, sortDirection])

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Event Logs Explorer</h2>
            <p className="text-sm text-slate-400">
              Technical event stream from devices, gateway, Elasticsearch, and Kibana.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
            <Database size={14} />
            Pipeline visibility active
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-5">
          <label className="relative block lg:col-span-2">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search event type, source, location, ID"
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

          <select
            value={pipelineFilter}
            onChange={(event) => setPipelineFilter(event.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-200 outline-none ring-violet-500/50 focus:ring-2"
          >
            {pipelineFilters.map((pipeline) => (
              <option key={pipeline} value={pipeline}>
                {pipeline}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
          <div className="inline-flex items-center gap-2">
            <Filter size={13} />
            Showing {filteredLogs.length} events
          </div>
          <button
            type="button"
            onClick={() =>
              setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'))
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-slate-300 hover:border-violet-500/40 hover:text-violet-200"
          >
            {sortDirection === 'desc' ? <ArrowDownAZ size={14} /> : <ArrowUpAZ size={14} />}
            {sortDirection === 'desc' ? 'Newest first' : 'Oldest first'}
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/55 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-950/70 text-xs uppercase tracking-[0.16em] text-slate-400">
              <tr>
                <th className="px-4 py-3">Event Type</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Action Taken</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Pipeline</th>
              </tr>
            </thead>

            <tbody>
              {filteredLogs.map((log) => (
                <tr key={log.id} className="border-t border-slate-800/90 text-slate-200">
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-slate-100">{log.eventType}</p>
                    <p className="text-xs text-slate-400">{log.id}</p>
                  </td>

                  <td className="px-4 py-3.5">
                    <p>{log.source}</p>
                    <p className="text-xs text-slate-400">{log.sourceType}</p>
                  </td>

                  <td className="px-4 py-3.5 text-slate-300">{formatTimestamp(log.timestamp)}</td>

                  <td className="px-4 py-3.5">
                    <span
                      className={[
                        'rounded-full border px-2.5 py-1 text-xs',
                        getSeverityClasses(log.severity),
                      ].join(' ')}
                    >
                      {log.severity}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 text-slate-300">{log.actionTaken}</td>
                  <td className="px-4 py-3.5 text-slate-300">{log.location}</td>

                  <td className="px-4 py-3.5">
                    <span
                      className={[
                        'rounded-full border px-2.5 py-1 text-xs',
                        getPipelineClasses(log.pipelineStatus),
                      ].join(' ')}
                    >
                      {log.pipelineStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            No event logs match your current filters.
          </div>
        ) : null}
      </section>
    </div>
  )
}

export default EventLogsPage
