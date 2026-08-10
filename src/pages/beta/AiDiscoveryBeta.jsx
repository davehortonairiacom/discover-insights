import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import AppIcon, { normApp as norm, domainsFromEvents, appDomain } from '../../components/AppIcon'
import { GapNote } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, daysSince } from '../../lib/useDashboardFeeds'
import { useAppActions, clearActions, overrideCount } from '../../lib/appActions'

const nf = new Intl.NumberFormat()
const FEEDS = ['shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'inventory-agents', 'inventory-external-agents', 'cloud-ai-platform', 'users']

// Vendor-rank hexagon, from the endpoint agent's securityScore. Letter grades
// and 0–100 scores both occur in the wild, so tone on either; grey n/a when
// the app never appeared on a managed endpoint.
function Hex({ value }) {
  const v = value == null || value === '' ? null : String(value)
  const n = Number(v)
  const tone = !v ? '#cbd5e1'
    : /^a/i.test(v) || n >= 80 ? '#34d399'
    : /^b/i.test(v) || n >= 60 ? '#facc15'
    : /^c/i.test(v) || n >= 40 ? '#fb923c'
    : '#f87171'
  return (
    <span className="relative inline-flex h-7 w-7 items-center justify-center" title={v ? `Security score: ${v}` : 'No security score — app not seen by the endpoint agent'}>
      <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full" aria-hidden><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill={tone} /></svg>
      <span className="relative text-[9px] font-bold text-slate-800">{v ? v.slice(0, 3) : 'n/a'}</span>
    </span>
  )
}

// Chip tone for a browser action value — allow-ish green, block-ish red,
// anything else amber, mirroring the competitor's authorization chips without
// inventing a workflow state Airia doesn't have.
function actionChip(action) {
  const a = String(action || '').toLowerCase()
  if (/allow|monitor|log|audit/.test(a)) return 'bg-emerald-50 text-emerald-700 ring-emerald-200'
  if (/block|deny/.test(a)) return 'bg-red-50 text-red-700 ring-red-200'
  return 'bg-amber-50 text-amber-700 ring-amber-200'
}

const ago = (iso) => {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const m = Math.floor((Date.now() - t) / 60000)
  if (m < 60) return `${Math.max(m, 1)}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.floor(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}
const abs = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

// Small stat in the header band: number over a labelled pill.
function BandStat({ value, label, pill = 'bg-sky-100 text-sky-700' }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <span className="text-xl font-semibold tabular-nums text-slate-900">{value}</span>
      <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${pill}`}>{label}</span>
    </div>
  )
}

// Reco's AI Discovery page is one inventory: app, users, discovery method,
// last seen, authorization state. Airia sees the same estate through three
// surfaces — browser events, the endpoint agent, and OAuth grant changes — so
// the inventory here is a merge keyed on application name, laid out after the
// competitor's inventory in this app's light theme.
export default function AiDiscoveryBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  // Two angles on the same estate: the apps (drill into users) and the users
  // (everyone seen, and which AI apps each of them touches).
  const [view, setView] = useState('apps')
  const actions = useAppActions()

  const apps = rowsOf(results['shadow-ai-top-apps'])
  const events = rowsOf(results['browser-events'])
  const endpointApps = rowsOf(results['endpoint-apps'])
  const grants = rowsOf(results['cloud-ai-platform'])

  // Latest sighting and action per app, from the newest page of events.
  const lastByApp = new Map()
  for (const e of events) {
    const app = e.sourceApplication
    if (!app) continue
    const t = new Date(e.timestamp).getTime()
    if (!lastByApp.has(app) || t > lastByApp.get(app).t) lastByApp.set(app, { t, when: e.timestamp, action: e.actionTaken })
  }

  const eventDomains = domainsFromEvents(events)
  const domainOf = (app) => appDomain(app, eventDomains)

  const endpointMatch = (app) => {
    const n = norm(app)
    return endpointApps.find((a) => { const d = norm(a.name); return d && n && (d.includes(n) || n.includes(d)) })
  }

  const aiGrantApps = [...new Set(grants.filter((g) => g.isAIService).map((g) => g.appName).filter(Boolean))]
  const onOAuth = (app) => {
    const n = norm(app)
    return aiGrantApps.some((g) => { const d = norm(g); return d && n && (d.includes(n) || n.includes(d)) })
  }

  const agentsRegistered = popOf(results['inventory-agents'])
  const agentsDiscovered = popOf(results['inventory-external-agents'])

  // The traffic-action split — the nearest real signal to Reco's authorization
  // counters (unsanctioned / sanctioned / to review).
  const actionCounts = events.reduce((acc, e) => {
    const k = e.actionTaken || 'Unknown'
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})

  const q = norm(query)
  const shown = [...apps]
    .sort((a, b) => (b.uniqueUserCount || 0) - (a.uniqueUserCount || 0))
    .filter((a) => !q || norm(a.sourceApplication).includes(q) || norm(domainOf(a.sourceApplication)).includes(q))

  const maxUsers = Math.max(...apps.map((a) => a.uniqueUserCount || 0), 1)

  // ---- The user angle: everyone seen touching AI, from events + OAuth grants,
  // joined to the directory for names. Only users the surfaces actually saw —
  // the directory alone doesn't put someone in the AI estate.
  const directory = new Map(rowsOf(results['users']).map((u) => [u.email, u]))
  const byUser = new Map()
  const userRec = (email) => {
    if (!byUser.has(email)) byUser.set(email, { email, apps: new Set(), events: 0, blocked: 0, lastSeen: null, grants: [] })
    return byUser.get(email)
  }
  for (const e of events) {
    if (!e.userEmail) continue
    const r = userRec(e.userEmail)
    r.events += 1
    if (/block|deny/i.test(String(e.actionTaken || ''))) r.blocked += 1
    if (e.sourceApplication) r.apps.add(e.sourceApplication)
    if (!r.lastSeen || new Date(e.timestamp) > new Date(r.lastSeen)) r.lastSeen = e.timestamp
  }
  for (const g of grants) {
    if (!g.isAIService || !g.userIdentifier) continue
    const r = userRec(g.userIdentifier)
    r.grants.push(g.appName)
  }
  const userRows = [...byUser.values()]
    .sort((a, b) => b.events - a.events)
    .filter((u) => !q || norm(u.email).includes(q) || [...u.apps].some((a) => norm(a).includes(q)))

  const overrides = overrideCount(actions)

  return (
    <BetaShell betaId="ai-discovery" hook={hook}
      title="AI App Discovery"
      subtitle="AI applications observed across browser, endpoint, and OAuth surfaces — who uses them and what happened to their traffic.">

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Stat band, in the competitor's grouped layout. */}
        <div className="flex flex-wrap items-stretch gap-x-6 gap-y-4 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="pr-6 sm:border-r sm:border-slate-200">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">AI Apps</div>
            <div className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{results['shadow-ai-top-apps'] ? nf.format(apps.length) : '—'}</div>
            <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400" title="/v1/ShadowAiEvents/analytics/top-apps — server-side aggregation, capped at the top 20 by events">top-apps window</div>
          </div>

          <div className="pr-6 sm:border-r sm:border-slate-200">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Insights</div>
            <div className="flex flex-wrap gap-5">
              <BandStat value={results['browser-events'] ? nf.format(popOf(results['browser-events'])) : '—'} label="Browser events" />
              <BandStat value={results['endpoint-apps'] ? nf.format(endpointApps.length) : '—'} label="On endpoints" />
              <BandStat value={results['cloud-ai-platform'] ? nf.format(aiGrantApps.length) : '—'} label="OAuth grants" pill="bg-amber-100 text-amber-700" />
              <BandStat value={agentsDiscovered != null ? nf.format(agentsDiscovered) : '—'} label="External agents" pill="bg-amber-100 text-amber-700" />
            </div>
          </div>

          <div>
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500" title="What the browser extension did with the traffic it saw — Airia's nearest real signal to an authorization workflow. Latest page of events only.">Traffic actions</div>
            {events.length === 0 ? <div className="text-sm text-slate-400">no events loaded</div> : (
              <div className="flex flex-wrap gap-5">
                {Object.entries(actionCounts).sort((a, b) => b[1] - a[1]).map(([action, n]) => (
                  <div key={action} className="flex flex-col items-start gap-1">
                    <span className="text-xl font-semibold tabular-nums text-slate-900">{nf.format(n)}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ${actionChip(action)}`}>{action}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ml-auto self-end text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Agents</div>
            <div className="mt-1 text-sm tabular-nums text-slate-700">
              {agentsRegistered != null ? nf.format(agentsRegistered) : '—'} <span className="text-slate-400">registered</span>
            </div>
            <div className="text-sm tabular-nums text-slate-700">
              {agentsDiscovered != null ? nf.format(agentsDiscovered) : '—'} <span className="text-slate-400">discovered</span>
            </div>
          </div>
        </div>

        {/* Toolbar: the two angles, plus search and the override reset. */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex rounded-lg bg-slate-100 p-0.5">
            {[['apps', `AI Apps · ${nf.format(shown.length)}`], ['users', `Users · ${nf.format(userRows.length)}`]].map(([id, label]) => (
              <button key={id} onClick={() => setView(id)}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${view === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
          {overrides > 0 && (
            <button onClick={clearActions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              title="Remove every locally-recorded revoke/block override">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /></svg>
              Clear {overrides} override{overrides === 1 ? '' : 's'}
            </button>
          )}
          <div className="relative ml-auto w-full max-w-xs">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={view === 'apps' ? 'App name or domain…' : 'User or app…'}
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none" />
          </div>
        </div>

        {/* The user angle: everyone the surfaces saw, and what each touches. */}
        {view === 'users' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-2.5 font-semibold">User</th>
                  <th className="px-3 py-2.5 font-semibold">AI Apps Used</th>
                  <th className="px-3 py-2.5 font-semibold">Events</th>
                  <th className="px-3 py-2.5 font-semibold">Blocked</th>
                  <th className="px-3 py-2.5 font-semibold">OAuth Grants</th>
                  <th className="px-3 py-2.5 font-semibold">Last Seen</th>
                </tr>
              </thead>
              <tbody>
                {userRows.length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">No user activity in the loaded windows.</td></tr>
                ) : userRows.map((u) => {
                  const person = directory.get(u.email)
                  const userOverrides = Object.keys(actions).filter((k) => k.endsWith(`|${u.email}`)).length
                  return (
                    <tr key={u.email} onClick={() => navigate(`/beta/ai-discovery/user/${encodeURIComponent(u.email)}`)}
                      className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                      title={`Open ${u.email}'s AI estate`}>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-600">
                            {(person ? `${person.firstName?.[0] || ''}${person.lastName?.[0] || ''}` : u.email.slice(0, 2)).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800">{person ? `${person.firstName} ${person.lastName}` : u.email}</div>
                            <div className="flex items-center gap-1.5 truncate text-[11px] text-slate-400">
                              {person && u.email}
                              {person?.isActive === false && <span className="rounded bg-red-50 px-1 py-px text-[9px] font-semibold text-red-600">deactivated</span>}
                              {userOverrides > 0 && <span className="rounded bg-amber-50 px-1 py-px text-[9px] font-semibold text-amber-700">{userOverrides} override{userOverrides === 1 ? '' : 's'}</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          {[...u.apps].slice(0, 6).map((a) => (
                            <Link key={a} to={`/beta/ai-discovery/${encodeURIComponent(a)}`} title={a} onClick={(e) => e.stopPropagation()}>
                              <AppIcon name={a} domain={domainOf(a)} className="h-6 w-6" />
                            </Link>
                          ))}
                          {u.apps.size > 6 && <span className="text-[11px] text-slate-400">+{u.apps.size - 6}</span>}
                          {u.apps.size === 0 && <span className="text-[11px] text-slate-400">grant only</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-slate-600">{nf.format(u.events)}</td>
                      <td className="px-3 py-2.5">
                        {u.blocked ? <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-600 ring-1 ring-red-200">{u.blocked}</span> : <span className="text-slate-300">0</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {u.grants.length ? (
                          <span className="truncate text-[11px] text-amber-700" title={u.grants.join(', ')}>{u.grants.length} · {u.grants[0]}{u.grants.length > 1 ? '…' : ''}</span>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{u.lastSeen ? (daysSince(u.lastSeen) === 0 ? 'today' : `${daysSince(u.lastSeen)}d ago`) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Inventory. */}
        {view === 'apps' && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                <th className="px-5 py-2.5 font-semibold">App Name</th>
                <th className="px-3 py-2.5 font-semibold">Category</th>
                <th className="px-3 py-2.5 font-semibold">Users</th>
                <th className="px-3 py-2.5 font-semibold">Vendor Rank</th>
                <th className="px-3 py-2.5 font-semibold">Discovery Method</th>
                <th className="px-3 py-2.5 font-semibold">Last Seen</th>
                <th className="px-3 py-2.5 font-semibold">Traffic Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">{apps.length === 0 ? 'No apps observed.' : 'No app matches the search.'}</td></tr>
              ) : shown.map((a) => {
                const app = a.sourceApplication
                const last = lastByApp.get(app)
                const ep = endpointMatch(app)
                const oauth = onOAuth(app)
                return (
                  <tr key={app} onClick={() => navigate(`/beta/ai-discovery/${encodeURIComponent(app)}`)}
                    className="cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50"
                    title={`Open detailed insights for ${app}`}>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-3">
                        <AppIcon name={app} domain={domainOf(app)} />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800">{app}</div>
                          {domainOf(app) && <div className="truncate text-[11px] text-slate-400">{domainOf(app)}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{ep?.type || ep?.provider || '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-8 shrink-0 tabular-nums text-slate-700">{nf.format(a.uniqueUserCount || 0)}</span>
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${((a.uniqueUserCount || 0) / maxUsers) * 100}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Hex value={ep?.securityScore} /></td>
                    <td className="px-3 py-2.5">
                      <span className="mr-1 inline-flex rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-sky-200">Browser</span>
                      {ep && <span className="mr-1 inline-flex rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-200">Endpoint</span>}
                      {oauth && <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200">OAuth</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      {last ? (
                        <div>
                          <div className="text-slate-700">{ago(last.when)}</div>
                          <div className="text-[11px] text-slate-400">{abs(last.when)}</div>
                        </div>
                      ) : <span className="text-slate-300" title="Not in the latest page of events — older than the loaded window">not in window</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      {last?.action
                        ? <span className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ring-1 ${actionChip(last.action)}`}>{last.action}</span>
                        : <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )}

        {/* OAuth-connected AI apps, the highest-risk discovery surface. */}
        {aiGrantApps.length > 0 && (
          <div className="border-t border-slate-200 px-5 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">OAuth-connected AI apps</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {aiGrantApps.map((g) => <span key={g} className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">{g}</span>)}
            </div>
          </div>
        )}
      </div>

      <GapNote>
        Reco's Authorization column (IT Approved / To Review / Sanctioned) has no Airia counterpart — no discovered-app feed carries a sanction state, so the chips here show the browser extension's actual traffic action instead. Their trend arrows need a baseline no single run has, and the Browser Policy lists still need a HAR. App icons are favicons resolved from each app's event domain; apps without one get a letter avatar.
      </GapNote>
    </BetaShell>
  )
}
