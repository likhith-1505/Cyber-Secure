const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
const SECURITY_REFRESH_KEY = 'cyber-secure:last-refresh'

async function toRequestError(response) {
  let detail = ''

  try {
    const payload = await response.json()
    if (typeof payload?.detail === 'string' && payload.detail.trim()) {
      detail = payload.detail.trim()
    } else if (Array.isArray(payload?.detail) && payload.detail.length > 0) {
      detail = payload.detail
        .map((item) => {
          const path = Array.isArray(item?.loc) ? item.loc.join('.') : 'request'
          const message = typeof item?.msg === 'string' ? item.msg : 'Invalid value'
          return `${path}: ${message}`
        })
        .join('; ')
    }
  } catch {
    // Fall back to status-only message when the response body is not JSON.
  }

  const statusMessage = `Request failed with status ${response.status}`
  return new Error(detail ? `${statusMessage}: ${detail}` : statusMessage)
}

async function apiGet(path) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
  })

  if (!response.ok) {
    throw await toRequestError(response)
  }

  return response.json()
}

async function apiPost(path, body) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw await toRequestError(response)
  }

  return response.json()
}

async function apiPatch(path, body) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw await toRequestError(response)
  }

  return response.json()
}

async function apiDelete(path) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'DELETE',
  })

  if (!response.ok) {
    throw await toRequestError(response)
  }

  return response.json()
}

export async function fetchDashboard() {
  const payload = await apiGet('/api/dashboard')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid dashboard response format')
  }

  return payload.data
}

export async function fetchDevices() {
  const payload = await apiGet('/api/devices')

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid devices response format')
  }

  return {
    devices: payload.data,
    meta: payload.meta || {},
  }
}

export async function fetchAlerts() {
  const payload = await apiGet('/api/alerts')

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid alerts response format')
  }

  return payload.data
}

export async function fetchLogs() {
  const payload = await apiGet('/api/logs')

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid logs response format')
  }

  return payload.data
}

export async function fetchAnalytics() {
  const payload = await apiGet('/api/analytics')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid analytics response format')
  }

  return payload.data
}

export async function fetchMonitoring() {
  const payload = await apiGet('/api/monitoring')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid monitoring response format')
  }

  return payload.data
}

export async function fetchNetworkThreatMonitor() {
  const payload = await apiGet('/api/network-threats')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid network threat monitor response format')
  }

  return payload.data
}

export async function fetchElasticHealth() {
  const payload = await apiGet('/api/monitoring/elastic-health')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid elastic health response format')
  }

  return payload.data
}

export async function fetchIntegrations() {
  const payload = await apiGet('/api/integrations')

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid integrations response format')
  }

  return payload.data
}

export async function fetchElasticIntegrationInfo() {
  const payload = await apiGet('/api/integrations/elastic')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid elastic integration response format')
  }

  return payload.data
}

export async function fetchElasticsearchSummary() {
  const payload = await apiGet('/api/analytics/elasticsearch/summary')

  if (!payload || (payload.status !== 'success' && payload.status !== 'error')) {
    throw new Error('Invalid elasticsearch summary response format')
  }

  return payload
}

export async function fetchElasticsearchRecent(size = 20) {
  const payload = await apiGet(`/api/analytics/elasticsearch/recent?size=${size}`)

  if (!payload || (payload.status !== 'success' && payload.status !== 'error')) {
    throw new Error('Invalid elasticsearch recent response format')
  }

  return payload
}

export async function searchEvents(params = {}) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value))
    }
  })

  const payload = await apiGet(`/api/search/events?${query.toString()}`)

  if (!payload || (payload.status !== 'success' && payload.status !== 'error')) {
    throw new Error('Invalid event search response format')
  }

  return payload
}

export async function fetchSettings() {
  const payload = await apiGet('/api/settings')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid settings response format')
  }

  return payload.data
}

export async function updateSettings(payload) {
  const response = await apiPatch('/api/settings', payload)

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid settings update response format')
  }

  return response
}

export async function fetchNotifications(limit = 30) {
  const payload = await apiGet(`/api/notifications?limit=${limit}`)

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid notifications response format')
  }

  return {
    notifications: payload.data,
    unread: Number(payload.unread || 0),
    total: Number(payload.total || payload.data.length),
  }
}

export async function markNotificationRead(notificationId) {
  const payload = await apiPatch(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    {},
  )

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid mark notification read response format')
  }

  return payload.data
}

export async function markAllNotificationsRead() {
  const payload = await apiPatch('/api/notifications/read-all', {})

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid mark all notifications read response format')
  }

  return payload.data
}

export async function clearAllNotifications() {
  const payload = await apiDelete('/api/notifications/clear-all')
  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid clear all notifications response format')
  }

  return payload.data
}

export async function clearAlertsDanger(confirmText = 'DELETE') {
  const payload = await apiPost('/api/settings/danger/clear-alerts', { confirm_text: confirmText })
  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid clear alerts response format')
  }
  return payload.data
}

export async function clearEventLogsDanger(confirmText = 'DELETE') {
  const payload = await apiPost('/api/settings/danger/clear-event-logs', {
    confirm_text: confirmText,
  })
  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid clear event logs response format')
  }
  return payload.data
}

export async function clearNotificationsDanger(confirmText = 'DELETE') {
  const payload = await apiPost('/api/settings/danger/clear-notifications', {
    confirm_text: confirmText,
  })
  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid clear notifications response format')
  }
  return payload.data
}

export async function fullResetDanger(confirmText = 'DELETE') {
  const payload = await apiPost('/api/settings/danger/full-reset', { confirm_text: confirmText })
  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid full reset response format')
  }
  return payload.data
}

export async function fetchAbout() {
  const payload = await apiGet('/api/about')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid about response format')
  }

  return payload.data
}

export async function createEvent(payload) {
  const response = await apiPost('/api/events', payload)

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid create event response format')
  }

  return response
}

export async function createSimulatedEvent(payload) {
  const response = await apiPost('/api/events', payload)

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid simulate event response format')
  }

  return response
}

export async function inferCameraIntelligence(payload) {
  const response = await apiPost('/api/camera/intelligence/infer', payload)

  if (!response || !response.image_path || !Array.isArray(response.detections)) {
    throw new Error('Invalid camera intelligence inference response format')
  }

  return response
}

export async function inferAndForwardCameraIntelligence(payload) {
  const response = await apiPost('/api/camera/intelligence/infer-and-forward', payload)

  if (!response || !response.inference || typeof response.forwarded !== 'boolean') {
    throw new Error('Invalid camera intelligence infer-and-forward response format')
  }

  return response
}

export async function fetchLatestAutomaticCameraResult() {
  const payload = await apiGet('/api/camera/intelligence/latest-auto')

  if (!payload || payload.status !== 'success') {
    throw new Error('Invalid latest automatic camera result response format')
  }

  return payload.data || null
}

export async function fetchEmployees() {
  const payload = await apiGet('/api/employees')

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid employees response format')
  }

  return {
    employees: payload.data,
    meta: payload.meta || {},
  }
}

export async function createEmployee(payload) {
  const response = await apiPost('/api/employees', payload)

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid create employee response format')
  }

  return response.data
}

export async function updateEmployee(recordId, payload) {
  const response = await apiPatch(`/api/employees/${encodeURIComponent(recordId)}`, payload)

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid update employee response format')
  }

  return response.data
}

export async function deleteEmployee(recordId) {
  const response = await apiDelete(`/api/employees/${encodeURIComponent(recordId)}`)

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid delete employee response format')
  }

  return response.data
}

export async function generateIncidentReport(eventId) {
  const query = eventId ? `?event_id=${encodeURIComponent(eventId)}` : ''
  const payload = await apiGet(`/api/reports/incident${query}`)

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid incident report response format')
  }

  return payload.data
}

export function notifySecurityDataChanged() {
  localStorage.setItem(SECURITY_REFRESH_KEY, String(Date.now()))
}

export function subscribeSecurityDataChanged(onChange) {
  const handleStorage = (event) => {
    if (event.key === SECURITY_REFRESH_KEY) {
      onChange()
    }
  }

  window.addEventListener('security-event-created', onChange)
  window.addEventListener('storage', handleStorage)

  return () => {
    window.removeEventListener('security-event-created', onChange)
    window.removeEventListener('storage', handleStorage)
  }
}

export async function updateAlertStatus(alertId, status) {
  const response = await apiPatch(`/api/alerts/${alertId}/status`, { status })

  if (!response || response.status !== 'success' || !response.data) {
    throw new Error('Invalid alert status update response format')
  }

  return response.data
}

export { API_BASE_URL }
