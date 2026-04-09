import { NavLink } from 'react-router-dom'
import { navigationItems, productBrand } from '../../config/navigation'

function Sidebar({ onNavigate }) {
  const BrandIcon = productBrand.icon

  return (
    <aside className="h-full border-r border-slate-800 bg-slate-950/85 backdrop-blur">
      <div className="border-b border-slate-800 px-6 py-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-violet-500/40 bg-violet-500/10 p-2 text-violet-300">
            <BrandIcon size={18} />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-wide text-slate-100">
              {productBrand.name}
            </p>
            <p className="text-xs text-slate-400">{productBrand.subtitle}</p>
          </div>
        </div>
      </div>

      <nav className="space-y-1 p-4">
        {navigationItems.map((item) => {
          const ItemIcon = item.icon
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onNavigate}
              className={({ isActive }) =>
                [
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                  isActive
                    ? 'bg-violet-500/15 text-violet-200 ring-1 ring-inset ring-violet-500/35'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-slate-100',
                ].join(' ')
              }
            >
              <ItemIcon size={17} className="opacity-90" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}

export default Sidebar
