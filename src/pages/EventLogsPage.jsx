import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownAZ, ArrowUpAZ, Clock, Database, Filter, RefreshCw, Search } from 'lucide-react'
import { API_BASE_URL, fetchLogs, generateIncidentReport, subscribeSecurityDataChanged } from '../services/api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { getAlertSeverityBadgeClasses } from '../utils/alertStyles'
import { formatToIST } from '../utils/timeFormat'
import { useSearchParams } from 'react-router-dom'

const severityFilters = ['All', 'Critical', 'High', 'Medium', 'Low', 'Info']
const sourceTypeFilters = ['All', 'Camera', 'Sensor', 'Lock', 'Gateway', 'Elasticsearch', 'Kibana']
const pipelineFilters = ['All', 'Indexed', 'Queued', 'Delayed', 'N/A']

function normalizeLogs(data) {
  return data.map((log) => ({
    id: log.id,
    eventType: log.event_type,
    source: log.source,
    sourceType: log.source_type,
    timestamp: log.timestamp,
    createdAt: log.created_at,
    severity: log.severity,
    actionTaken: log.action_taken,
    location: log.location,
    pipelineStatus: log.pipeline_status,
    imageUrl: log.image_url,
    captureReference: log.capture_reference,
    annotatedImagePath: log.annotated_image_path,
    highestConfidence: log.highest_confidence,
    detectionCount: Number(log.detection_count ?? 0),
  }))
}

function resolveEvidenceUrl(path) {
  const raw = String(path || '').trim()
  if (!raw) {
    return ''
  }
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw
  }
  if (raw.startsWith('/camera-intelligence-output/')) {
    return `${API_BASE_URL}${raw}`
  }
  return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(raw)}`
}

function getPipelineClasses(status) {
  if (status === 'Indexed') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  if (status === 'Queued') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  if (status === 'Delayed') return 'border-amber-500/40 bg-amber-500/10 text-amber-200'
  return 'border-slate-500/40 bg-slate-500/10 text-slate-200'
}

function EventLogsPage() {
  const [searchParams] = useSearchParams()
  const [eventLogs, setEventLogs] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [sourceTypeFilter, setSourceTypeFilter] = useState('All')
  const [pipelineFilter, setPipelineFilter] = useState('All')
  const [sortDirection, setSortDirection] = useState('desc')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)
  const [generatedReport, setGeneratedReport] = useState(null)
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)
  const [reportMessage, setReportMessage] = useState('')
  const [reportError, setReportError] = useState('')
  const [highlightedEventId, setHighlightedEventId] = useState('')
  const targetEventAppliedRef = useRef(false)
  const eventRowRefs = useRef({})

  const targetEventId = (searchParams.get('event') || '').trim()
  const targetRoom = (searchParams.get('room') || '').trim()

  const loadLogs = async () => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetchLogs()
      setEventLogs(normalizeLogs(response))
      setLastRefresh(new Date())
    } catch {
      setError('Unable to load event logs. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadLogs()
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(loadLogs)
  }, [])

  const handleManualRefresh = async () => {
    setIsRefreshing(true)
    try {
      const response = await fetchLogs()
      setEventLogs(normalizeLogs(response))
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
      const response = await fetchLogs()
      setEventLogs(normalizeLogs(response))
      setLastRefresh(new Date())
    } catch {
      // Silent fail on auto-refresh
    }
  }, 12000)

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
      const aTimeRaw = new Date(a.createdAt || a.timestamp).getTime()
      const bTimeRaw = new Date(b.createdAt || b.timestamp).getTime()
      const aTime = Number.isFinite(aTimeRaw) ? aTimeRaw : 0
      const bTime = Number.isFinite(bTimeRaw) ? bTimeRaw : 0
      return sortDirection === 'desc' ? bTime - aTime : aTime - bTime
    })
  }, [eventLogs, search, severityFilter, sourceTypeFilter, pipelineFilter, sortDirection])

  useEffect(() => {
    if (!targetEventId || targetEventAppliedRef.current) {
      return
    }

    setSearch(targetEventId)
    setSeverityFilter('All')
    setSourceTypeFilter('All')
    setPipelineFilter('All')
    setHighlightedEventId(targetEventId)
    targetEventAppliedRef.current = true
  }, [targetEventId])

  useEffect(() => {
    if (!targetRoom || targetEventId || targetEventAppliedRef.current) {
      return
    }

    setSearch(targetRoom)
    setSeverityFilter('All')
    setSourceTypeFilter('All')
    setPipelineFilter('All')
    targetEventAppliedRef.current = true
  }, [targetRoom, targetEventId])

  useEffect(() => {
    if (!targetEventId) {
      return
    }

    const match = filteredLogs.find((item) => item.id === targetEventId)
    if (!match) {
      return
    }

    const node = eventRowRefs.current[targetEventId]
    if (!node) {
      return
    }

    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedEventId(targetEventId)

    const timeout = window.setTimeout(() => {
      setHighlightedEventId((current) => (current === targetEventId ? '' : current))
    }, 2500)

    return () => window.clearTimeout(timeout)
  }, [filteredLogs, targetEventId])

  const handleGenerateReport = async (eventId) => {
    setIsGeneratingReport(true)
    setReportMessage('')
    setReportError('')

    try {
      const report = await generateIncidentReport(eventId)
      setGeneratedReport(report)
      setReportMessage(
        `Incident report generated for ${report.event_id || 'latest event'}.`,
      )
    } catch (err) {
      setReportError(err?.message || 'Unable to generate incident report.')
    } finally {
      setIsGeneratingReport(false)
    }
  }

  const handleDownloadReport = () => {
    if (!generatedReport) {
      return
    }

    const fileBody = JSON.stringify(generatedReport, null, 2)
    const blob = new Blob([fileBody], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `incident-report-${generatedReport.event_id || 'latest'}.txt`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)]">
        <div className="flex items-center gap-3 text-slate-300">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
          <p className="text-sm">Loading event logs...</p>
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
          onClick={loadLogs}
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
          <h1 className="text-2xl font-bold text-slate-100">Event Logs</h1>
          <p className="mt-1 text-sm text-slate-400">Real-time event stream from all security sources</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed"
            title="Refresh event logs"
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

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleGenerateReport()}
            disabled={isGeneratingReport}
            className="rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-60"
          >
            {isGeneratingReport ? 'Generating...' : 'Generate Latest Report'}
          </button>
          {generatedReport ? (
            <button
              type="button"
              onClick={handleDownloadReport}
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 transition hover:bg-emerald-500/20"
            >
              Download Report
            </button>
          ) : null}
        </div>

        {reportMessage ? <p className="mb-3 text-sm text-emerald-300">{reportMessage}</p> : null}
        {reportError ? <p className="mb-3 text-sm text-rose-300">{reportError}</p> : null}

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
                <th className="px-4 py-3">Evidence</th>
                <th className="px-4 py-3">Report</th>
              </tr>
            </thead>

            <tbody>
              {filteredLogs.map((log) => (
                <tr
                  key={log.id}
                  ref={(node) => {
                    if (node) {
                      eventRowRefs.current[log.id] = node
                    }
                  }}
                  className={[
                    'border-t border-slate-800/90 text-slate-200 transition-colors',
                    highlightedEventId === log.id ? 'bg-violet-500/10' : '',
                  ].join(' ')}
                >
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-slate-100">{log.eventType}</p>
                    <p className="text-xs text-slate-400">{log.id}</p>
                  </td>

                  <td className="px-4 py-3.5">
                    <p>{log.source}</p>
                    <p className="text-xs text-slate-400">{log.sourceType}</p>
                  </td>

                  <td className="px-4 py-3.5 text-slate-300">{formatToIST(log.timestamp)}</td>

                  <td className="px-4 py-3.5">
                    <span
                      className={[
                        'rounded-full border px-2.5 py-1 text-xs',
                        getAlertSeverityBadgeClasses(log.severity),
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

                  <td className="px-4 py-3.5">
                    {resolveEvidenceUrl(log.annotatedImagePath || log.captureReference || log.imageUrl) ? (
                      <div className="space-y-1">
                        <a
                          href={resolveEvidenceUrl(log.annotatedImagePath || log.captureReference || log.imageUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-violet-200 hover:text-violet-100"
                        >
                          Open evidence
                        </a>
                        {log.detectionCount > 0 ? (
                          <p className="text-[11px] text-slate-400">
                            detections: {log.detectionCount}
                            {log.highestConfidence != null
                              ? ` | conf ${(Number(log.highestConfidence) * 100).toFixed(1)}%`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">N/A</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleGenerateReport(log.id)}
                      disabled={isGeneratingReport}
                      className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-60"
                    >
                      Generate Report
                    </button>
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

      {generatedReport ? (
        <section className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-5 shadow-[0_0_0_1px_rgba(168,85,247,0.15),0_20px_45px_rgba(2,6,23,0.35)]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-violet-100">Generated Incident Report (JSON)</h2>
            <button
              type="button"
              onClick={handleDownloadReport}
              className="rounded-lg border border-violet-400/50 bg-violet-400/15 px-2.5 py-1 text-xs text-violet-100 hover:bg-violet-400/25"
            >
              Download Text
            </button>
          </div>
          <pre className="max-h-[360px] overflow-auto rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs text-slate-200">
            {JSON.stringify(generatedReport, null, 2)}
          </pre>
        </section>
      ) : null}
    </div>
  )
}

export default EventLogsPage
