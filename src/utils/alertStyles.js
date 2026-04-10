export function toSeverityBand(value) {
  const normalized = String(value || '').trim().toLowerCase()
  if (normalized === 'critical') return 'Critical'
  if (normalized === 'high') return 'High'
  if (normalized === 'warning') return 'Warning'
  if (normalized === 'medium') return 'Medium'
  if (normalized === 'low') return 'Low'
  return 'Unknown'
}

export function getAlertSeverityBadgeClasses(severity) {
  const band = toSeverityBand(severity)
  if (band === 'Critical') return 'border-rose-500/40 bg-rose-500/10 text-rose-200'
  if (band === 'High') return 'border-orange-500/40 bg-orange-500/10 text-orange-200'
  if (band === 'Warning') return 'border-amber-500/40 bg-amber-500/10 text-amber-200'
  if (band === 'Medium') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  if (band === 'Low') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  return 'border-slate-500/40 bg-slate-500/10 text-slate-200'
}

export function getAlertStatusBadgeClasses(status) {
  const normalized = String(status || '').trim().toLowerCase()
  if (normalized === 'open') return 'border-rose-500/40 bg-rose-500/10 text-rose-200'
  if (normalized === 'investigating') return 'border-violet-500/40 bg-violet-500/10 text-violet-200'
  if (normalized === 'resolved') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  return 'border-slate-500/40 bg-slate-500/10 text-slate-200'
}
