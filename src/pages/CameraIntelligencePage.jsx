import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchLatestAutomaticCameraResult,
  inferAndForwardCameraIntelligence,
  inferCameraIntelligence,
  fetchEmployees,
  API_BASE_URL,
} from '../services/api'

const defaultImagePath = '/home/arc/Documents/Important/HomeIntrusion-Detection/backend/test_images/bus.jpg'
const defaultConfidence = 0.35
const defaultForwardContext = {
  device_id: 'CAM-LIVING-001',
  device_name: 'Living Room Camera',
  source_device: 'Living Room Camera',
  room_location: 'Living Room',
}

function buildOriginalImageUrl(imagePath) {
  return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(imagePath)}`
}

function buildAnnotatedImageUrl(annotatedPath) {
  if (!annotatedPath) {
    return ''
  }
  if (annotatedPath.startsWith('http://') || annotatedPath.startsWith('https://')) {
    return annotatedPath
  }
  if (annotatedPath.startsWith('/')) {
    return `${API_BASE_URL}${annotatedPath}`
  }
  return `${API_BASE_URL}/${annotatedPath}`
}

function CameraIntelligencePage() {
  const [imagePath, setImagePath] = useState(defaultImagePath)
  const [confidenceThreshold, setConfidenceThreshold] = useState(defaultConfidence)
  const [cameraApiKey, setCameraApiKey] = useState(import.meta.env.VITE_CAM_API_KEY || '')
  const [result, setResult] = useState(null)
  const [latestAutoResult, setLatestAutoResult] = useState(null)
  const [employees, setEmployees] = useState([])
  const [manualReviewStatus, setManualReviewStatus] = useState('pending_review')
  const [linkedEmployeeRecordId, setLinkedEmployeeRecordId] = useState('')
  const [detectionTimestamp, setDetectionTimestamp] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadEmployees = async () => {
      try {
        const payload = await fetchEmployees()
        setEmployees(payload.employees)
      } catch {
        // Manual review can continue even if employee directory is unavailable.
      }
    }

    loadEmployees()
  }, [])

  useEffect(() => {
    const loadLatestAutoResult = async () => {
      try {
        const payload = await fetchLatestAutomaticCameraResult()
        setLatestAutoResult(payload)
      } catch {
        setLatestAutoResult(null)
      }
    }

    loadLatestAutoResult()
  }, [result])

  const inference = result?.inference || result
  const forwardInfo = result?.forwarded !== undefined ? result : null

  const originalImageUrl = useMemo(
    () => (inference?.image_path ? buildOriginalImageUrl(inference.image_path) : ''),
    [inference?.image_path],
  )

  const annotatedImageUrl = useMemo(
    () => buildAnnotatedImageUrl(inference?.annotated_image_path || ''),
    [inference?.annotated_image_path],
  )

  const linkedEmployee = useMemo(
    () => employees.find((item) => item.record_id === linkedEmployeeRecordId) || null,
    [employees, linkedEmployeeRecordId],
  )

  const runInference = async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await inferCameraIntelligence({
        image_path: imagePath,
        confidence_threshold: Number(confidenceThreshold),
      })
      setResult(response)
      setDetectionTimestamp(new Date().toISOString())
      setManualReviewStatus('pending_review')
      setLinkedEmployeeRecordId('')
    } catch (err) {
      setError(err?.message || 'Camera inference failed')
    } finally {
      setIsLoading(false)
    }
  }

  const runInferenceAndForward = async () => {
    if (!cameraApiKey.trim()) {
      setError('Camera API key is required for infer-and-forward')
      return
    }

    setIsLoading(true)
    setError('')
    try {
      const response = await inferAndForwardCameraIntelligence({
        image_path: imagePath,
        confidence_threshold: Number(confidenceThreshold),
        forward_context: {
          ...defaultForwardContext,
          api_key: cameraApiKey.trim(),
        },
      })
      setResult(response)
      setDetectionTimestamp(new Date().toISOString())
      setManualReviewStatus('pending_review')
      setLinkedEmployeeRecordId('')
    } catch (err) {
      setError(err?.message || 'Camera infer-and-forward failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Camera Intelligence Results</h1>
        <p className="mt-1 text-sm text-slate-400">
          Demo-only object detection with annotated output and optional pipeline forwarding.
        </p>
      </div>

      <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
        <div className="mb-4 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-3">
          <p className="text-xs uppercase tracking-[0.12em] text-violet-200">Latest Automatic DL Result</p>
          {latestAutoResult ? (
            <div className="mt-2 grid gap-3 md:grid-cols-[120px_1fr]">
              <div className="overflow-hidden rounded-lg border border-violet-500/20 bg-slate-950/60">
                {buildAnnotatedImageUrl(latestAutoResult.annotated_image_path || latestAutoResult.capture_reference || latestAutoResult.image_url) ? (
                  <img
                    src={buildAnnotatedImageUrl(latestAutoResult.annotated_image_path || latestAutoResult.capture_reference || latestAutoResult.image_url)}
                    alt="Latest automatic detection evidence"
                    className="h-24 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-24 items-center justify-center text-xs text-violet-100/70">No image</div>
                )}
              </div>
              <div className="grid gap-2 text-sm text-violet-100 md:grid-cols-2">
                <p>Event: {latestAutoResult.event_type} ({latestAutoResult.event_id})</p>
                <p>Location: {latestAutoResult.location || 'Unknown'}</p>
                <p>
                  Detection count: {latestAutoResult.detection_count ?? 0}
                  {latestAutoResult.highest_confidence != null
                    ? ` | Highest confidence: ${(Number(latestAutoResult.highest_confidence) * 100).toFixed(1)}%`
                    : ''}
                </p>
                <p>Why flagged: {latestAutoResult.why_flagged || 'N/A'}</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-violet-100/80">No automatic camera result yet. Send a camera event with an image path to trigger DL.</p>
          )}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <label className="text-sm text-slate-300">
            Image path
            <input
              value={imagePath}
              onChange={(event) => setImagePath(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
          </label>

          <label className="text-sm text-slate-300">
            Confidence threshold
            <input
              type="number"
              min="0.05"
              max="0.95"
              step="0.01"
              value={confidenceThreshold}
              onChange={(event) => setConfidenceThreshold(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
          </label>

          <label className="text-sm text-slate-300 lg:col-span-2">
            Camera API key (only for infer-and-forward)
            <input
              value={cameraApiKey}
              onChange={(event) => setCameraApiKey(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={runInference}
            disabled={isLoading}
            className="rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-sm text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-60"
          >
            {isLoading ? 'Running...' : 'Infer Only'}
          </button>
          <button
            type="button"
            onClick={runInferenceAndForward}
            disabled={isLoading}
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-60"
          >
            {isLoading ? 'Running...' : 'Infer + Forward'}
          </button>
        </div>

        {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
      </article>

      {inference ? (
        <>
          <article className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <h2 className="text-sm font-semibold text-slate-200">Original image</h2>
              {originalImageUrl ? (
                <img src={originalImageUrl} alt="Original inference input" className="mt-3 max-h-[420px] w-full rounded-lg object-contain" />
              ) : (
                <p className="mt-3 text-sm text-slate-400">Unavailable</p>
              )}
              <p className="mt-2 break-all text-xs text-slate-400">{inference.image_path}</p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <h2 className="text-sm font-semibold text-slate-200">Annotated image</h2>
              {annotatedImageUrl ? (
                <img src={annotatedImageUrl} alt="Annotated detection output" className="mt-3 max-h-[420px] w-full rounded-lg object-contain" />
              ) : (
                <p className="mt-3 text-sm text-slate-400">No annotated image generated</p>
              )}
              <p className="mt-2 break-all text-xs text-slate-400">{inference.annotated_image_path || 'N/A'}</p>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Detection Count</p>
                <p className="mt-1 text-xl font-semibold text-slate-100">{inference.detection_count ?? 0}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Highest Confidence</p>
                <p className="mt-1 text-xl font-semibold text-slate-100">
                  {inference.highest_confidence != null ? `${(Number(inference.highest_confidence) * 100).toFixed(1)}%` : 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Mapped Event Type</p>
                <p className="mt-1 text-xl font-semibold text-slate-100">{inference.event_payload?.event_type || 'none'}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">Forward Status</p>
                <p className="mt-1 text-xl font-semibold text-slate-100">
                  {forwardInfo ? (forwardInfo.forwarded ? 'Forwarded' : 'Not forwarded') : 'Infer only'}
                </p>
              </div>
            </div>

            {inference.event_payload ? (
              <p className="mt-4 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-sm text-violet-200">
                Why flagged: {inference.event_payload.action_taken}
              </p>
            ) : (
              <p className="mt-4 rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-300">
                Why flagged: no security-mapped object was detected.
              </p>
            )}

            {forwardInfo ? (
              <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
                Pipeline forwarding: {forwardInfo.message}
              </p>
            ) : null}
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-200">Manual Review Panel</h2>
              <Link
                to="/employee-directory"
                className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200 hover:bg-violet-500/20"
              >
                Open Employee Directory
              </Link>
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
                <p className="text-xs uppercase tracking-[0.12em] text-slate-400">Detection Timestamp</p>
                <p className="mt-1 text-sm text-slate-200">{detectionTimestamp || 'Not captured yet'}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
                <p className="text-xs uppercase tracking-[0.12em] text-slate-400">Camera / Location</p>
                <p className="mt-1 text-sm text-slate-200">
                  {(forwardInfo?.inference?.event_payload?.source_device || inference.event_payload?.source_device || 'Camera Intelligence')}
                  {' - '}
                  {(inference.event_payload?.room_location || defaultForwardContext.room_location || 'Unknown')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 lg:col-span-2">
                <p className="text-xs uppercase tracking-[0.12em] text-slate-400">Why Flagged</p>
                <p className="mt-1 text-sm text-slate-200">
                  {inference.event_payload?.action_taken || 'No security-mapped detection available for flagging.'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
                <p className="text-xs uppercase tracking-[0.12em] text-slate-400">Mapped Backend Event Type</p>
                <p className="mt-1 text-sm text-slate-200">{inference.event_payload?.event_type || 'none'}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
                <p className="text-xs uppercase tracking-[0.12em] text-slate-400">Manual Review Status</p>
                <select
                  value={manualReviewStatus}
                  onChange={(event) => setManualReviewStatus(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
                >
                  <option value="pending_review">pending_review</option>
                  <option value="reviewed">reviewed</option>
                  <option value="escalated">escalated</option>
                  <option value="false_positive">false_positive</option>
                </select>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 lg:col-span-2">
                <p className="text-xs uppercase tracking-[0.12em] text-slate-400">Optional Employee Link (Manual)</p>
                <select
                  value={linkedEmployeeRecordId}
                  onChange={(event) => setLinkedEmployeeRecordId(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
                >
                  <option value="">None selected</option>
                  {employees.map((employee) => (
                    <option key={employee.record_id} value={employee.record_id}>
                      {employee.full_name} ({employee.badge_id}) - {employee.status}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-slate-400">
                  Manual analyst reference only. This does not perform biometric matching.
                </p>
                {linkedEmployee ? (
                  <div className="mt-3 rounded-lg border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-xs text-violet-100">
                    <p className="font-medium">Linked Employee: {linkedEmployee.full_name}</p>
                    <p className="mt-1">Role: {linkedEmployee.designation}</p>
                    <p>Department: {linkedEmployee.department}</p>
                    <p>Badge ID: {linkedEmployee.badge_id}</p>
                    <p>Status: {linkedEmployee.status}</p>
                    <p className="mt-1 text-violet-100/80">Notes: {linkedEmployee.notes || 'No notes available'}</p>
                  </div>
                ) : null}
              </div>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200">Detections</h2>
            {Array.isArray(inference.detections) && inference.detections.length > 0 ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-[0.12em] text-slate-400">
                    <tr>
                      <th className="pb-2">Label</th>
                      <th className="pb-2">Confidence</th>
                      <th className="pb-2">Classification</th>
                      <th className="pb-2">Mapped Event</th>
                      <th className="pb-2">Why Flagged</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-200">
                    {inference.detections.map((item, index) => (
                      <tr key={`${item.label}-${index}`} className="border-t border-slate-800">
                        <td className="py-2">{item.label}</td>
                        <td className="py-2">{(Number(item.confidence || 0) * 100).toFixed(1)}%</td>
                        <td className="py-2">{item.classification || 'unmapped'}</td>
                        <td className="py-2">{item.backend_event_type || 'none'}</td>
                        <td className="py-2">{item.flag_reason || 'No reason provided'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No detections above the selected threshold.</p>
            )}
          </article>

          <article className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-5">
            <h2 className="text-sm font-semibold text-violet-200">Future Scope (Non-functional Placeholder)</h2>
            <p className="mt-2 text-sm text-violet-100/90">
              Upcoming: automated watchlist matching and external criminal database integration.
            </p>
            <p className="mt-1 text-xs text-violet-100/80">
              Current release is manual-review only and does not implement face recognition or biometric identity matching.
            </p>
          </article>
        </>
      ) : null}
    </section>
  )
}

export default CameraIntelligencePage