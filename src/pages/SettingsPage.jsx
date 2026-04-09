import { useState } from 'react'
import { BellRing, Eye, Lock, MonitorCog, ShieldCheck, SlidersHorizontal } from 'lucide-react'

function ToggleControl({ label, description, enabled, onChange }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/55 px-4 py-3">
      <div>
        <p className="text-sm font-medium text-slate-100">{label}</p>
        <p className="mt-1 text-xs text-slate-400">{description}</p>
      </div>
      <button
        type="button"
        onClick={onChange}
        className={[
          'relative mt-0.5 h-6 w-11 rounded-full border transition',
          enabled
            ? 'border-violet-500/40 bg-violet-500/30'
            : 'border-slate-700 bg-slate-800',
        ].join(' ')}
        aria-pressed={enabled}
      >
        <span
          className={[
            'absolute top-[3px] h-4 w-4 rounded-full bg-white transition',
            enabled ? 'left-[22px]' : 'left-[3px]',
          ].join(' ')}
        />
      </button>
    </div>
  )
}

function SliderControl({ label, description, value, onChange, min = 1, max = 10 }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/55 px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-100">{label}</p>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>
        <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-xs text-violet-200">
          {value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-violet-500"
      />
    </div>
  )
}

function PlaceholderField({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/55 px-4 py-3">
      <p className="text-sm font-medium text-slate-100">{label}</p>
      <p className="mt-1 text-sm text-slate-300">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  )
}

function SettingsSection({ title, description, icon: Icon, children }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-2.5 text-violet-300">
          <Icon size={16} />
        </span>
        <div>
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          <p className="mt-1 text-sm text-slate-400">{description}</p>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function SettingsPage() {
  const [awayMode, setAwayMode] = useState(true)
  const [cameraRecording, setCameraRecording] = useState(true)
  const [alertNotifications, setAlertNotifications] = useState(true)
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [deviceAutoBlock, setDeviceAutoBlock] = useState(true)
  const [loginProtection, setLoginProtection] = useState(true)
  const [motionSensitivity, setMotionSensitivity] = useState(7)
  const [intrusionSensitivity, setIntrusionSensitivity] = useState(8)

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <h1 className="text-lg font-semibold text-slate-100">System Settings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure security behavior, monitoring controls, and integration preferences for
          Cyber-Secure Smart Home Intrusion Detection.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <SettingsSection
          title="Security Preferences"
          description="Core account and home defense controls."
          icon={ShieldCheck}
        >
          <ToggleControl
            label="Away Mode"
            description="Automatically enforce stricter intrusion checks while occupants are away."
            enabled={awayMode}
            onChange={() => setAwayMode((prev) => !prev)}
          />
          <ToggleControl
            label="Login Protection"
            description="Require additional verification on suspicious sign-in behavior."
            enabled={loginProtection}
            onChange={() => setLoginProtection((prev) => !prev)}
          />
          <SliderControl
            label="Intrusion Sensitivity"
            description="Global aggressiveness for intrusion detection rules."
            value={intrusionSensitivity}
            onChange={setIntrusionSensitivity}
          />
        </SettingsSection>

        <SettingsSection
          title="Device Security"
          description="Controls related to endpoint-level behavior and enforcement."
          icon={Lock}
        >
          <ToggleControl
            label="Device Auto-Block"
            description="Automatically quarantine devices after repeated authentication failures."
            enabled={deviceAutoBlock}
            onChange={() => setDeviceAutoBlock((prev) => !prev)}
          />
          <SliderControl
            label="Motion Sensitivity"
            description="Adjust motion trigger sensitivity for detection-capable devices."
            value={motionSensitivity}
            onChange={setMotionSensitivity}
          />
          <ToggleControl
            label="Camera Recording"
            description="Allow camera streams to record evidence on suspicious activity."
            enabled={cameraRecording}
            onChange={() => setCameraRecording((prev) => !prev)}
          />
        </SettingsSection>

        <SettingsSection
          title="Alert Preferences"
          description="Manage when and how operators are notified."
          icon={BellRing}
        >
          <ToggleControl
            label="Alert Notifications"
            description="Enable in-app and push notifications for intrusion-related alerts."
            enabled={alertNotifications}
            onChange={() => setAlertNotifications((prev) => !prev)}
          />
          <ToggleControl
            label="Email Alerts"
            description="Send email alerts for unresolved high-severity incidents."
            enabled={emailAlerts}
            onChange={() => setEmailAlerts((prev) => !prev)}
          />
          <PlaceholderField
            label="Escalation Window"
            value="10 minutes before auto-escalation"
            hint="Placeholder for future workflow configuration"
          />
        </SettingsSection>

        <SettingsSection
          title="Monitoring Preferences"
          description="Observability refresh and dashboard behavior controls."
          icon={MonitorCog}
        >
          <PlaceholderField
            label="Live Dashboard Refresh"
            value="Every 30 seconds"
            hint="Placeholder control for refresh interval"
          />
          <PlaceholderField
            label="Incident Timeline Window"
            value="Last 24 hours"
            hint="Placeholder for selecting analysis lookback range"
          />
          <PlaceholderField
            label="Device Health Polling"
            value="Every 60 seconds"
            hint="Placeholder for monitoring cadence configuration"
          />
        </SettingsSection>

        <SettingsSection
          title="Integration Preferences"
          description="Background Elasticsearch and Kibana integration settings."
          icon={SlidersHorizontal}
        >
          <PlaceholderField
            label="Elasticsearch Retention"
            value="90 days (hot), 365 days (archive)"
            hint="Placeholder for retention policy management"
          />
          <PlaceholderField
            label="Kibana Sync Preference"
            value="Auto-sync enabled every 30 seconds"
            hint="Placeholder for sync mode and frequency"
          />
          <PlaceholderField
            label="Telemetry Index Pattern"
            value="home-sec-events-*"
            hint="Placeholder for index pattern customization"
          />
        </SettingsSection>

        <SettingsSection
          title="System Preferences"
          description="General application behavior and visual settings."
          icon={Eye}
        >
          <PlaceholderField
            label="Theme / Appearance"
            value="Dark theme with purple accent"
            hint="Placeholder for future theme selector"
          />
          <PlaceholderField
            label="Timezone"
            value="UTC+00:00"
            hint="Placeholder for localization settings"
          />
          <PlaceholderField
            label="Audit Log Verbosity"
            value="Standard"
            hint="Placeholder for event verbosity tuning"
          />
        </SettingsSection>
      </div>
    </div>
  )
}

export default SettingsPage
