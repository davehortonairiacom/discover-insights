import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Logo from './Logo'
import { useDemoActive, setDemoData } from '../lib/demoData'

const AVATAR_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6']
function seedIndex(s, n) { let h = 0; for (let i = 0; i < (s || '').length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % n }
function initials(name) { const p = (name || '').split(' ').filter(Boolean); return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '?' }

// Placeholder identity — this baseline has no auth wired up.
const USER = { name: 'Dave Horton', email: 'dave@example.com', role: 'Admin' }

export default function TopBar({ onToggleSidebar }) {
  const [q, setQ] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const searchRef = useRef(null)
  const demo = useDemoActive()
  // The demo/real switch appears wherever demo data actually applies. That is the
  // Insights dashboards AND the executive dashboard — the latter was missing
  // before, which meant demo could be left on there with no control to clear it.
  const path = useLocation().pathname
  const demoApplies = path.startsWith('/insights') || path.startsWith('/dashboard')

  // ⌘K / Ctrl+K focuses the search box (the badge advertises this shortcut).
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:px-4">
      <button onClick={onToggleSidebar} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Toggle menu">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
      </button>
      <Link to="/" className="mr-1 flex items-center pl-1 text-slate-900 hover:opacity-80"><Logo className="h-7" /></Link>

      <form onSubmit={(e) => e.preventDefault()} className="mx-auto hidden w-full max-w-xl px-4 sm:block">
        <div className="relative">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" strokeLinecap="round" /></svg>
          <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-12 text-sm focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400">⌘ K</span>
        </div>
      </form>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {demoApplies && (
          <button role="switch" aria-checked={demo} onClick={() => setDemoData(!demo)}
            title={demo ? 'Showing fabricated sample records — switch back to real feeds' : 'Populate the dashboards with fabricated sample records'}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
            <span className={`text-xs font-medium ${demo ? 'text-amber-600' : 'text-slate-500'}`}>{demo ? 'Demo data' : 'Real data'}</span>
            <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${demo ? 'bg-amber-500' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${demo ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
          </button>
        )}
        <div className="relative">
          <button onClick={() => setMenuOpen((v) => !v)} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ backgroundColor: AVATAR_COLORS[seedIndex(USER.email, AVATAR_COLORS.length)] }}>{initials(USER.name)}</span>
            <span className="hidden text-left leading-tight md:block">
              <span className="block text-sm font-medium text-slate-800">{USER.name}</span>
              <span className="block text-xs text-slate-400">{USER.role}</span>
            </span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className="hidden text-slate-400 md:block"><path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 z-50 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <div className="border-b border-slate-100 px-3 py-2">
                  <div className="truncate text-sm font-medium text-slate-800">{USER.name}</div>
                  <div className="truncate text-xs text-slate-400">{USER.email}</div>
                </div>
                <button className="block w-full px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50">Sign out</button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
