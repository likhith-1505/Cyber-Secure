const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
const SECURITY_REFRESH_KEY = 'cyber-secure:last-refresh'

async function apiGet(path) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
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
    throw new Error(`Request failed with status ${response.status}`)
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
    throw new Error(`Request failed with status ${response.status}`)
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

  return payload.data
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

export async function fetchIntegrations() {
  const payload = await apiGet('/api/integrations')

  if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
    throw new Error('Invalid integrations response format')
  }

  return payload.data
}

export async function fetchSettings() {
  const payload = await apiGet('/api/settings')

  if (!payload || payload.status !== 'success' || !payload.data) {
    throw new Error('Invalid settings response format')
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
