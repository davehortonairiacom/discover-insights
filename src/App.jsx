import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import TopBar from './components/TopBar'
import Sidebar from './components/Sidebar'

export default function App() {
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  // Close the mobile drawer on navigation.
  useEffect(() => { setDrawer(false) }, [location.pathname])

  return (
    <div className="flex h-screen flex-col bg-slate-50 text-slate-900">
      <TopBar onToggleSidebar={() => setDrawer((v) => !v)} />

      <div className="flex min-h-0 flex-1">
        {/* Desktop sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
          <Sidebar />
        </aside>

        {/* Mobile drawer */}
        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
            <div className="absolute left-0 top-0 h-full w-72 border-r border-slate-200 bg-white shadow-xl">
              <Sidebar onNavigate={() => setDrawer(false)} />
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 sm:py-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
