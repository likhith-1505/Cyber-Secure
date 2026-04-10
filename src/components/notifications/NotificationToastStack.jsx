import { AlertTriangle, BellRing, Info, ShieldAlert, X } from 'lucide-react'
import { toSeverityBand } from '../../utils/alertStyles'

function getSeverityTheme(severity) {
  const band = toSeverityBand(severity)

  if (band === 'Critical') {
    return {
      frame: 'border-rose-500/45 bg-slate-950/95 shadow-[0_12px_38px_rgba(244,63,94,0.18)]',
      badge: 'border-rose-500/35 bg-rose-500/15 text-rose-200',
      Icon: AlertTriangle,
      iconClass: 'text-rose-300',
    }
  }

  if (band === 'High') {
    return {
      frame: 'border-amber-500/45 bg-slate-950/95 shadow-[0_12px_38px_rgba(245,158,11,0.16)]',
      badge: 'border-amber-500/35 bg-amber-500/12 text-amber-200',
      Icon: ShieldAlert,
      iconClass: 'text-amber-300',
    }
  }

  if (band === 'Warning') {
    return {
      frame: 'border-amber-500/45 bg-slate-950/95 shadow-[0_12px_38px_rgba(245,158,11,0.16)]',
      badge: 'border-amber-500/35 bg-amber-500/12 text-amber-200',
      Icon: ShieldAlert,
      iconClass: 'text-amber-300',
    }
  }

  if (band === 'Medium') {
    return {
      frame: 'border-violet-500/45 bg-slate-950/95 shadow-[0_12px_38px_rgba(139,92,246,0.18)]',
      badge: 'border-violet-500/35 bg-violet-500/12 text-violet-200',
      Icon: BellRing,
      iconClass: 'text-violet-300',
    }
  }

  if (band === 'Low') {
    return {
      frame: 'border-emerald-500/35 bg-slate-950/95 shadow-[0_12px_38px_rgba(16,185,129,0.12)]',
      badge: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200',
      Icon: BellRing,
      iconClass: 'text-emerald-300',
    }
  }

  return {
    frame: 'border-cyan-500/35 bg-slate-950/95 shadow-[0_12px_38px_rgba(56,189,248,0.16)]',
    badge: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200',
    Icon: Info,
    iconClass: 'text-cyan-300',
  }
}

function formatTime(value) {
  if (!value) {
    return ''
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return ''
  }

  return parsed.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function NotificationToastStack({ toasts, onDismiss }) {
  if (toasts.length === 0) {
    return null
  }

  return (
    <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-[min(92vw,360px)] flex-col gap-2.5 md:right-6">
      {toasts.map((toast) => {
        const theme = getSeverityTheme(toast.severity)
        const Icon = theme.Icon
        const time = formatTime(toast.timestamp)

        return (
          <article
            key={toast.toastId}
            className={[
              'pointer-events-auto rounded-2xl border px-3.5 py-3 backdrop-blur',
              'transition-transform duration-200 hover:-translate-y-0.5',
              theme.frame,
            ].join(' ')}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-lg border border-slate-700/80 bg-slate-900/75 p-1.5">
                <Icon size={14} className={theme.iconClass} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-1 text-sm font-semibold text-slate-100">{toast.title}</p>
                  <button
                    type="button"
                    onClick={() => onDismiss(toast.toastId)}
                    className="rounded-md p-0.5 text-slate-500 hover:bg-slate-800/90 hover:text-slate-200"
                    aria-label="Dismiss notification"
                  >
                    <X size={14} />
                  </button>
                </div>

                <p className="mt-1 line-clamp-2 text-xs text-slate-300">{toast.message}</p>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className={['rounded-full border px-2 py-0.5 text-[10px]', theme.badge].join(' ')}>
                    {toast.severity}
                  </span>
                  {time ? <span className="text-[10px] text-slate-400">{time}</span> : null}
                </div>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}

export default NotificationToastStack
