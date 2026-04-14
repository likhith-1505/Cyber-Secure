import { useMemo, useState } from 'react'
import {
  inferAndForwardCameraIntelligence,
  inferCameraIntelligence,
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
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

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

  const runInference = async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await inferCameraIntelligence({
        image_path: imagePath,
        confidence_threshold: Number(confidenceThreshold),
      })
      setResult(response)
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
        </>
      ) : null}
    </section>
  )
}

export default CameraIntelligencePage