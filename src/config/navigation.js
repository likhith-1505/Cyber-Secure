import {
  ActivitySquare,
  BellRing,
  Cable,
  Camera,
  Database,
  FlaskConical,
  IdCard,
  LayoutDashboard,
  Network,
  Radar,
  Settings,
  Shield,
  Smartphone,
  UserRound,
} from 'lucide-react'

export const navigationItems = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Demo Mode', path: '/demo-mode', icon: FlaskConical },
  { label: 'Devices', path: '/devices', icon: Smartphone },
  { label: 'Employee Directory', path: '/employee-directory', icon: IdCard },
  { label: 'Alerts', path: '/alerts', icon: BellRing },
  { label: 'Event Logs', path: '/event-logs', icon: Database },
  { label: 'Analytics', path: '/analytics', icon: ActivitySquare },
  { label: 'Camera Intelligence', path: '/camera-intelligence', icon: Camera },
  { label: 'Network Threat Monitor', path: '/network-threat-monitor', icon: Network },
  { label: 'Monitoring', path: '/monitoring', icon: Radar },
  { label: 'Integrations', path: '/integrations', icon: Cable },
  { label: 'Settings', path: '/settings', icon: Settings },
  { label: 'About', path: '/about', icon: UserRound },
]

export const pageTitles = Object.fromEntries(
  navigationItems.map((item) => [item.path, item.label]),
)

export const productBrand = {
  icon: Shield,
  name: 'Cyber-Secure',
  subtitle: 'Smart Home IDS',
}
