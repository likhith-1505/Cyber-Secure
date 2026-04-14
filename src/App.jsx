import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import AnalyticsPage from './pages/AnalyticsPage'
import AlertsPage from './pages/AlertsPage'
import DashboardPage from './pages/DashboardPage'
import DevicesPage from './pages/DevicesPage'
import DemoModePage from './pages/DemoModePage'
import EmployeeDirectoryPage from './pages/EmployeeDirectoryPage'
import EventLogsPage from './pages/EventLogsPage'
import IntegrationsPage from './pages/IntegrationsPage'
import MonitoringPage from './pages/MonitoringPage'
import NetworkThreatMonitorPage from './pages/NetworkThreatMonitorPage'
import SettingsPage from './pages/SettingsPage'
import AboutPage from './pages/AboutPage'
import CameraIntelligencePage from './pages/CameraIntelligencePage'
import LoginPage from './pages/LoginPage'
import { isAuthenticated } from './services/auth'

function RequireAuth() {
  const location = useLocation()
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}

function PublicOnlyRoute() {
  if (isAuthenticated()) {
    return <Navigate to="/dashboard" replace />
  }
  return <LoginPage />
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnlyRoute />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/demo-mode" element={<DemoModePage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/employee-directory" element={<EmployeeDirectoryPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/event-logs" element={<EventLogsPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/monitoring" element={<MonitoringPage />} />
        <Route path="/network-threat-monitor" element={<NetworkThreatMonitorPage />} />
        <Route path="/integrations" element={<IntegrationsPage />} />
        <Route path="/camera-intelligence" element={<CameraIntelligencePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/about" element={<AboutPage />} />
        </Route>
      </Route>

      <Route
        path="*"
        element={<Navigate to={isAuthenticated() ? '/dashboard' : '/login'} replace />}
      />
    </Routes>
  )
}

export default App
