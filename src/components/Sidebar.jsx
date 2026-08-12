import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { FEEDS, GROUPS, feedsByGroup, isLoadable } from '../lib/feeds'
import { INSIGHTS, QUESTIONS, insightsByQuestion, readiness } from '../lib/insights'
import { BETA, PERSONAS, betaByPersona, betaReadiness } from '../lib/insightsBeta'
import { useConnection, isConnected } from '../lib/connection'

// Inline icon set (stroke-based, 18px) keyed by name.
const I = {
  feeds: 'M4 6h16M4 12h16M4 18h10',
  insights: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.4.3.6.7.6 1.1h5.8c0-.4.2-.8.6-1.1A6 6 0 0012 3z',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1.08-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 8.6a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z',
  beta: 'M9 3h6M10 3v5.2L4.6 17.4A2.4 2.4 0 006.7 21h10.6a2.4 2.4 0 002.1-3.6L14 8.2V3M7.5 14h9',
  chevron: 'M9 6l6 6-6 6',
  dashboard: 'M4 13h6V4H4v9zM14 20h6v-9h-6v9zM4 20h6v-4H4v4zM14 8h6V4h-6v4z',
}
function Icon({ name, className = 'h-[18px] w-[18px]' }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}><path d={I[name]} /></svg>
}

const linkBase = 'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors'
const activeCls = 'bg-indigo-50 text-indigo-700'
const idleCls = 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
const cls = ({ isActive }) => `${linkBase} ${isActive ? activeCls : idleCls}`

// Count pill shown on the right of a nav row.
function Badge({ n, active }) {
  if (n == null) return null
  return (
    <span className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${active ? 'bg-indigo-100 text-indigo-700' : n > 0 ? 'bg-slate-200 text-slate-600' : 'bg-slate-100 text-slate-400'}`}>
      {n}
    </span>
  )
}

export default function Sidebar({ onNavigate }) {
  const location = useLocation()
  const conn = useConnection()
  const connected = isConnected(conn)
  const [open, setOpen] = useState(() => location.pathname.startsWith('/feeds'))
  const [openInsights, setOpenInsights] = useState(() => location.pathname.startsWith('/insights'))
  const [openBeta, setOpenBeta] = useState(() => location.pathname.startsWith('/beta'))

  const feedsActive = location.pathname === '/feeds'
  const insightsActive = location.pathname === '/insights'
  const betaActive = location.pathname === '/beta'

  // Each feed group collapses independently. All start open, so the menu looks
  // the same until you choose to fold something away.
  const [openGroups, setOpenGroups] = useState(() => new Set(GROUPS))
  const toggleGroup = (g) => setOpenGroups((prev) => {
    const next = new Set(prev)
    next.has(g) ? next.delete(g) : next.add(g)
    return next
  })

  // Same treatment for the four audit questions.
  const [openQ, setOpenQ] = useState(() => new Set(QUESTIONS.map((q) => q.id)))
  const toggleQ = (id) => setOpenQ((prev) => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })

  // Never leave the feed or insight you're viewing hidden inside a collapsed group.
  useEffect(() => {
    const feed = FEEDS.find((f) => location.pathname === `/feeds/${f.id}`)
    if (feed) setOpenGroups((prev) => (prev.has(feed.group) ? prev : new Set(prev).add(feed.group)))
    const insight = INSIGHTS.find((i) => location.pathname === `/insights/${i.id}`)
    if (insight) {
      setOpenInsights(true)
      setOpenQ((prev) => (prev.has(insight.question) ? prev : new Set(prev).add(insight.question)))
    }
    if (BETA.some((b) => location.pathname === `/beta/${b.id}`)) setOpenBeta(true)
  }, [location.pathname])

  return (
    <nav className="flex h-full flex-col overflow-y-auto px-2 py-3" onClick={onNavigate}>
      {/* Dashboard — the landing surface, above the catalogs it summarises. */}
      <NavLink to="/dashboard" className={cls}>
        <Icon name="dashboard" />
        <span>Dashboard</span>
      </NavLink>

      {/* Feeds — expandable, mirroring the Airia audit sidebar. */}
      <div className={`${linkBase} pr-2 ${feedsActive ? activeCls : idleCls}`}>
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v) }}
          className="-ml-1 shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-600" aria-label={open ? 'Collapse' : 'Expand'}
        >
          <Icon name="chevron" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        <Link to="/feeds" className="flex min-w-0 flex-1 items-center gap-2">
          <Icon name="feeds" />
          <span>Feeds</span>
        </Link>
      </div>

      {open && (
        // Tree treatment so parentage reads at a glance: a vertical guide with a
        // connector tick into each feed.
        <div className="mb-1 ml-[1.4rem] border-l-2 border-slate-200">
          {GROUPS.map((group) => {
            const items = feedsByGroup(group)
            if (items.length === 0) return null
            const groupOpen = openGroups.has(group)
            return (
            <div key={group}>
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleGroup(group) }}
                aria-expanded={groupOpen}
                className="flex w-full items-center gap-1 rounded-r-lg px-2 pb-0.5 pt-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600"
              >
                <Icon name="chevron" className={`h-3 w-3 shrink-0 transition-transform ${groupOpen ? 'rotate-90' : ''}`} />
                <span className="truncate">{group}</span>
                {/* Count stays visible when collapsed, so a folded group still says what it holds. */}
                <span className="ml-auto shrink-0 pr-1 tabular-nums text-slate-300">{items.length}</span>
              </button>
              {groupOpen && items.map((f) => {
                const active = location.pathname === `/feeds/${f.id}`
                return (
                  <Link key={f.id} to={`/feeds/${f.id}`} title={f.name}
                    className={`flex items-center gap-2 rounded-r-lg py-1.5 pr-2 transition-colors ${active ? activeCls : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                    <span className="h-px w-3 shrink-0 bg-slate-300" aria-hidden />
                    {/* Green = loadable now; amber = path known but unconfirmed; grey = no endpoint yet. */}
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      !isLoadable(f) ? 'bg-slate-300'
                        : f.verified === 'live' ? (connected ? 'bg-emerald-400' : 'bg-emerald-200')
                        : 'bg-sky-300'}`} />
                    <span className="truncate text-[13px]">{f.name}</span>
                  </Link>
                )
              })}
            </div>
            )
          })}
        </div>
      )}

      {/* Insights — the fifteen audit reports, grouped by the question they answer. */}
      <div className={`${linkBase} pr-2 ${insightsActive ? activeCls : idleCls}`}>
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpenInsights((v) => !v) }}
          className="-ml-1 shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-600" aria-label={openInsights ? 'Collapse' : 'Expand'}
        >
          <Icon name="chevron" className={`h-3.5 w-3.5 transition-transform ${openInsights ? 'rotate-90' : ''}`} />
        </button>
        <Link to="/insights" className="flex min-w-0 flex-1 items-center gap-2">
          <Icon name="insights" />
          <span>Insights</span>
        </Link>
      </div>

      {openInsights && (
        <div className="mb-1 ml-[1.4rem] border-l-2 border-slate-200">
          {QUESTIONS.map((q) => {
            const items = insightsByQuestion(q.id)
            const qOpen = openQ.has(q.id)
            return (
              <div key={q.id}>
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleQ(q.id) }}
                  aria-expanded={qOpen} title={q.title}
                  className="flex w-full items-center gap-1 rounded-r-lg px-2 pb-0.5 pt-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600"
                >
                  <Icon name="chevron" className={`h-3 w-3 shrink-0 transition-transform ${qOpen ? 'rotate-90' : ''}`} />
                  <span className="truncate">{q.label} · {q.title}</span>
                  <span className="ml-auto shrink-0 pr-1 tabular-nums text-slate-300">{items.length}</span>
                </button>
                {qOpen && items.map((i) => {
                  const active = location.pathname === `/insights/${i.id}`
                  const state = readiness(i).state
                  return (
                    <Link key={i.id} to={`/insights/${i.id}`} title={i.name}
                      className={`flex items-center gap-2 rounded-r-lg py-1.5 pr-2 transition-colors ${active ? activeCls : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                      <span className="h-px w-3 shrink-0 bg-slate-300" aria-hidden />
                      {/* Green = every signal live; amber = some documented; red = a signal has no endpoint. */}
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${state === 'ready' ? 'bg-emerald-400' : state === 'partial' ? 'bg-amber-300' : 'bg-red-300'}`} />
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">{i.num}</span>
                      <span className="truncate text-[13px]">{i.name}</span>
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      {/* Insights Beta — dashboards derived from competitor screens. */}
      <div className={`${linkBase} pr-2 ${betaActive ? activeCls : idleCls}`}>
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpenBeta((v) => !v) }}
          className="-ml-1 shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-600" aria-label={openBeta ? 'Collapse' : 'Expand'}
        >
          <Icon name="chevron" className={`h-3.5 w-3.5 transition-transform ${openBeta ? 'rotate-90' : ''}`} />
        </button>
        <Link to="/beta" className="flex min-w-0 flex-1 items-center gap-2">
          <Icon name="beta" />
          <span>Insights Beta</span>
          <span className="ml-auto shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">beta</span>
        </Link>
      </div>

      {openBeta && (
        <div className="mb-1 ml-[1.4rem] border-l-2 border-slate-200">
          {/* Grouped by the persona each dashboard serves; personas with no
              dashboard yet are only listed on the index page, not here. */}
          {PERSONAS.map((p) => {
            const items = betaByPersona(p.id)
            if (items.length === 0) return null
            return (
              <div key={p.id}>
                <div title={p.blurb}
                  className="flex w-full items-center gap-1 px-2 pb-0.5 pt-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span className="truncate">{p.name}</span>
                  <span className="ml-auto shrink-0 pr-1 tabular-nums text-slate-300">{items.length}</span>
                </div>
                {items.map((b) => {
                  const active = location.pathname === `/beta/${b.id}`
                  return (
                    <Link key={b.id} to={`/beta/${b.id}`} title={b.name}
                      className={`flex items-center gap-2 rounded-r-lg py-1.5 pr-2 transition-colors ${active ? activeCls : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                      <span className="h-px w-3 shrink-0 bg-slate-300" aria-hidden />
                      {/* Green = every feed live; amber = some documented, unconfirmed. */}
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${betaReadiness(b) === 'ready' ? 'bg-emerald-400' : 'bg-amber-300'}`} />
                      <span className="truncate text-[13px]">{b.name}</span>
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      <NavLink to="/settings" className={cls}>
        <Icon name="settings" /><span>Settings</span>
        {!connected && <Badge n={1} />}
      </NavLink>

      <div className="flex-1" />
      <div className="px-3 pt-4 text-[11px] text-slate-400">© {new Date().getFullYear()} Airia Enterprise AI</div>
    </nav>
  )
}
