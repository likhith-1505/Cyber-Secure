import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopHeader from './TopHeader'

function AppLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_10%_0%,rgba(139,92,246,0.18),transparent_40%),radial-gradient(circle_at_100%_100%,rgba(76,29,149,0.22),transparent_45%)]" />

      <div className="relative z-10 flex min-h-screen">
        <div className="hidden w-72 shrink-0 lg:block">
          <Sidebar />
        </div>

        {isSidebarOpen ? (
          <>
            <button
              type="button"
              className="fixed inset-0 z-30 bg-slate-950/70 lg:hidden"
              onClick={() => setIsSidebarOpen(false)}
              aria-label="Close navigation"
            />
            <div className="fixed inset-y-0 left-0 z-40 w-72 lg:hidden">
              <Sidebar onNavigate={() => setIsSidebarOpen(false)} />
            </div>
          </>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <TopHeader onOpenMenu={() => setIsSidebarOpen(true)} />
          <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}

export default AppLayout
