import { useState } from 'react'
import { AlertTriangle, BellRing, Eye, Lock, MonitorCog, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useEffect } from 'react'
import {
  clearAlertsDanger,
  clearEventLogsDanger,
  clearNotificationsDanger,
  fetchSettings,
  fullResetDanger,
  notifySecurityDataChanged,
  updateSettings,
} from '../services/api'
import { applyThemePreference } from '../utils/theme'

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

function ReadOnlyField({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/55 px-4 py-3">
      <p className="text-sm font-medium text-slate-100">{label}</p>
      <p className="mt-1 text-sm text-slate-300">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  )
}

function SelectControl({ label, description, value, options, onChange }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/55 px-4 py-3">
      <p className="text-sm font-medium text-slate-100">{label}</p>
      <p className="mt-1 text-xs text-slate-400">{description}</p>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-violet-500/60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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
  const [alertNotifications, setAlertNotifications] = useState(true)
  const [deviceAutoBlock, setDeviceAutoBlock] = useState(true)
  const [motionSensitivity, setMotionSensitivity] = useState(7)
  const [intrusionSensitivity, setIntrusionSensitivity] = useState(8)
  const [themeAppearance, setThemeAppearance] = useState('dark')
  const [metadataFields, setMetadataFields] = useState({
    escalationWindow: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    liveDashboardRefresh: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    incidentTimelineWindow: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    deviceHealthPolling: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    elasticsearchRetention: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    kibanaSyncPreference: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    telemetryIndexPattern: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    themeAppearance: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    timezone: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
    auditLogVerbosity: {
      value: 'Not configured',
      hint: 'No backend value is currently available.',
    },
  })
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveFeedback, setSaveFeedback] = useState('')

  const [confirmAction, setConfirmAction] = useState(null)
  const [confirmText, setConfirmText] = useState('')
  const [isDangerBusy, setIsDangerBusy] = useState(false)
  const [dangerFeedback, setDangerFeedback] = useState('')
  const [dangerError, setDangerError] = useState('')

  function normalizeSettings(data) {
    return {
      securityPreferences: data.security_preferences || {},
      deviceSecurity: data.device_security || {},
      alertPreferences: data.alert_preferences || {},
      monitoringPreferences: data.monitoring_preferences || {},
      integrationPreferences: data.integration_preferences || {},
      systemPreferences: data.system_preferences || {},
    }
  }

  const loadSettings = async () => {
    setIsLoading(true)
    setError('')

    try {
      const payload = await fetchSettings()
      const normalized = normalizeSettings(payload)

      setAwayMode(Boolean(normalized.securityPreferences.away_mode))
      setIntrusionSensitivity(Number(normalized.securityPreferences.intrusion_sensitivity ?? 8))

      setDeviceAutoBlock(Boolean(normalized.deviceSecurity.device_auto_block))
      setMotionSensitivity(Number(normalized.deviceSecurity.motion_sensitivity ?? 7))

      setAlertNotifications(Boolean(normalized.alertPreferences.alert_notifications))

      const serverTheme = normalized.systemPreferences.theme_appearance?.value || 'dark'
      setThemeAppearance(serverTheme)
      applyThemePreference(serverTheme, { persist: true })

      setMetadataFields((prev) => ({
        ...prev,
        escalationWindow:
          normalized.alertPreferences.escalation_window || prev.escalationWindow,
        liveDashboardRefresh:
          normalized.monitoringPreferences.live_dashboard_refresh || prev.liveDashboardRefresh,
        incidentTimelineWindow:
          normalized.monitoringPreferences.incident_timeline_window || prev.incidentTimelineWindow,
        deviceHealthPolling:
          normalized.monitoringPreferences.device_health_polling || prev.deviceHealthPolling,
        elasticsearchRetention:
          normalized.integrationPreferences.elasticsearch_retention || prev.elasticsearchRetention,
        kibanaSyncPreference:
          normalized.integrationPreferences.kibana_sync_preference || prev.kibanaSyncPreference,
        telemetryIndexPattern:
          normalized.integrationPreferences.telemetry_index_pattern || prev.telemetryIndexPattern,
        themeAppearance: normalized.systemPreferences.theme_appearance || prev.themeAppearance,
        timezone: normalized.systemPreferences.timezone || prev.timezone,
        auditLogVerbosity:
          normalized.systemPreferences.audit_log_verbosity || prev.auditLogVerbosity,
      }))
    } catch (_err) {
      setError('Unable to load settings. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadSettings()
  }, [])

  const saveSettings = async () => {
    setIsSaving(true)
    setSaveFeedback('')
    setError('')

    try {
      await updateSettings({
        security_preferences: {
          away_mode: awayMode,
          intrusion_sensitivity: intrusionSensitivity,
        },
        device_security: {
          device_auto_block: deviceAutoBlock,
          motion_sensitivity: motionSensitivity,
        },
        alert_preferences: {
          alert_notifications: alertNotifications,
        },
        system_preferences: {
          theme_appearance: themeAppearance,
        },
      })

      applyThemePreference(themeAppearance, { persist: true })
      setSaveFeedback('Settings saved successfully.')
    } catch (_err) {
      setError('Unable to save settings. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const dangerActions = [
    {
      key: 'clear-alerts',
      label: 'Clear Alerts',
      action: clearAlertsDanger,
      successText: 'Alerts cleared.',
    },
    {
      key: 'clear-event-logs',
      label: 'Clear Event Logs',
      action: clearEventLogsDanger,
      successText: 'Event logs cleared.',
    },
    {
      key: 'clear-notifications',
      label: 'Clear Notifications',
      action: clearNotificationsDanger,
      successText: 'Notifications cleared.',
    },
    {
      key: 'full-reset',
      label: 'Full System Reset / Delete All Data',
      action: fullResetDanger,
      successText: 'Full reset completed.',
    },
  ]

  const runDangerAction = async () => {
    if (!confirmAction) {
      return
    }

    setDangerError('')
    setDangerFeedback('')

    if (confirmText.trim() !== 'DELETE') {
      setDangerError('Type DELETE exactly to confirm this action.')
      return
    }

    setIsDangerBusy(true)
    try {
      await confirmAction.action('DELETE')
      setDangerFeedback(confirmAction.successText)
      setConfirmAction(null)
      setConfirmText('')
      notifySecurityDataChanged()
      await loadSettings()
    } catch (_err) {
      setDangerError('Action failed. Please retry.')
    } finally {
      setIsDangerBusy(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="space-y-4 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-violet-500" />
          <p className="text-slate-400">Loading settings...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="text-sm text-red-200">{error}</p>
        <button
          type="button"
          onClick={loadSettings}
          className="mt-4 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/20"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/55 p-5 shadow-[0_0_0_1px_rgba(148,163,184,0.05),0_20px_45px_rgba(2,6,23,0.45)] md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-slate-100">System Settings</h1>
          <button
            type="button"
            onClick={saveSettings}
            disabled={isSaving}
            className="rounded-lg border border-violet-500/50 bg-violet-500/15 px-4 py-2 text-sm font-medium text-violet-200 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-400">
          Configure security behavior, monitoring controls, and integration preferences for
          Cyber-Secure Smart Home Intrusion Detection.
        </p>
        {saveFeedback ? (
          <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {saveFeedback}
          </p>
        ) : null}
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
          <ReadOnlyField
            label="Escalation Window"
            value={metadataFields.escalationWindow.value}
            hint={metadataFields.escalationWindow.hint}
          />
        </SettingsSection>

        <SettingsSection
          title="Monitoring Preferences"
          description="Observability refresh and dashboard behavior controls."
          icon={MonitorCog}
        >
          <ReadOnlyField
            label="Live Dashboard Refresh"
            value={metadataFields.liveDashboardRefresh.value}
            hint={metadataFields.liveDashboardRefresh.hint}
          />
          <ReadOnlyField
            label="Incident Timeline Window"
            value={metadataFields.incidentTimelineWindow.value}
            hint={metadataFields.incidentTimelineWindow.hint}
          />
          <ReadOnlyField
            label="Device Health Polling"
            value={metadataFields.deviceHealthPolling.value}
            hint={metadataFields.deviceHealthPolling.hint}
          />
        </SettingsSection>

        <SettingsSection
          title="Integration Preferences"
          description="Background Elasticsearch and Kibana integration settings."
          icon={SlidersHorizontal}
        >
          <ReadOnlyField
            label="Elasticsearch Retention"
            value={metadataFields.elasticsearchRetention.value}
            hint={metadataFields.elasticsearchRetention.hint}
          />
          <ReadOnlyField
            label="Kibana Sync Preference"
            value={metadataFields.kibanaSyncPreference.value}
            hint={metadataFields.kibanaSyncPreference.hint}
          />
          <ReadOnlyField
            label="Telemetry Index Pattern"
            value={metadataFields.telemetryIndexPattern.value}
            hint={metadataFields.telemetryIndexPattern.hint}
          />
        </SettingsSection>

        <SettingsSection
          title="System Preferences"
          description="General application behavior and visual settings."
          icon={Eye}
        >
          <SelectControl
            label="Theme / Appearance"
            description="Switch between dark, light, or system theme."
            value={themeAppearance}
            onChange={(value) => {
              setThemeAppearance(value)
              applyThemePreference(value, { persist: true })
            }}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
              { value: 'system', label: 'System' },
            ]}
          />
          <ReadOnlyField
            label="Timezone"
            value={metadataFields.timezone.value}
            hint={metadataFields.timezone.hint}
          />
          <ReadOnlyField
            label="Audit Log Verbosity"
            value={metadataFields.auditLogVerbosity.value}
            hint={metadataFields.auditLogVerbosity.hint}
          />
        </SettingsSection>

        <SettingsSection
          title="Danger Zone"
          description="Destructive actions for safe demo reset and test cleanup."
          icon={AlertTriangle}
        >
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <p className="text-sm text-red-200">
              These actions permanently delete data from the running environment.
            </p>
            <p className="mt-1 text-xs text-red-300/80">Type DELETE to confirm each action.</p>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            {dangerActions.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setConfirmAction(item)
                  setConfirmText('')
                  setDangerError('')
                  setDangerFeedback('')
                }}
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-left text-sm text-red-200 transition hover:bg-red-500/20"
              >
                {item.label}
              </button>
            ))}
          </div>

          {confirmAction ? (
            <div className="rounded-xl border border-red-500/40 bg-slate-950/70 p-4">
              <p className="text-sm font-medium text-red-200">Confirm: {confirmAction.label}</p>
              <p className="mt-1 text-xs text-slate-400">
                Enter DELETE below, then confirm to continue.
              </p>
              <input
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                placeholder="Type DELETE"
                className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-red-500/70"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={runDangerAction}
                  disabled={isDangerBusy}
                  className="rounded-lg border border-red-500/60 bg-red-500/20 px-3 py-2 text-sm font-medium text-red-100 transition hover:bg-red-500/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isDangerBusy ? 'Processing...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmAction(null)
                    setConfirmText('')
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {dangerFeedback ? (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
              {dangerFeedback}
            </p>
          ) : null}

          {dangerError ? (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {dangerError}
            </p>
          ) : null}
        </SettingsSection>
      </div>
    </div>
  )
}

export default SettingsPage
