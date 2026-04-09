import { Bell, Menu } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { pageTitles } from '../../config/navigation'

function TopHeader({ onOpenMenu }) {
  const location = useLocation()
  const currentTitle = pageTitles[location.pathname] ?? 'Dashboard'

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/70 px-4 py-3 backdrop-blur md:px-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="inline-flex rounded-lg border border-slate-700 p-2 text-slate-300 hover:border-slate-600 hover:text-white lg:hidden"
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-slate-500">
              Intrusion Detection
            </p>
            <h1 className="text-lg font-semibold text-slate-100">{currentTitle}</h1>
          </div>
        </div>

        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:border-violet-500/50 hover:text-slate-100"
        >
          <Bell size={16} />
          Notifications
        </button>
      </div>
    </header>
  )
}

export default TopHeader
