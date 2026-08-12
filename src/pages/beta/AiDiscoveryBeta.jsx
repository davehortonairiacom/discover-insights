import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import AppIcon, { normApp as norm, domainsFromEvents, appDomain } from '../../components/AppIcon'
import { GapNote, Panel } from '../../components/DashShell'
import { Sparkline, MiniBars, Ring, RingLegend, VBars, HBars } from '../../components/charts'
import { useDashboardFeeds, rowsOf, popOf, daysSince, answered as feedAnswered } from '../../lib/useDashboardFeeds'
import { useAppActions, clearActions, overrideCount } from '../../lib/appActions'
import { rowMentions, allViolationRows, violationsAvailable } from '../../lib/findings'
import { appRisk, violationBuckets, RISK_BANDS } from '../../lib/appRisk'

const nf = new Intl.NumberFormat()
const FEEDS = [
  'shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'inventory-agents',
  'inventory-external-agents', 'cloud-ai-platform', 'users',
  // Risk is scored partly from violations, and the country panel from the
  // gateway feed — both are read here so the charts are not proxies.
  'dlp-violations', 'security-violations', 'gateway-monitoring',
]

// The three surfaces an app can be seen on, and the combinations that matter.
// Every app in this inventory has Browser by construction: the top-apps
// aggregation is browser-derived.
const SURFACES = [
  { key: 'browser', label: 'Browser', cls: 'bg-sky-500' },
  { key: 'endpoint', label: 'Endpoint', cls: 'bg-violet-500' },
  { key: 'oauth', label: 'OAuth', cls: 'bg-amber-500' },
]
const COMBOS = [
  { key: 'b', label: 'Browser only', on: ['browser'], color: '#ef4444' },
  { key: 'be', label: 'Browser + Endpoint', on: ['browser', 'endpoint'], color: '#6366f1' },
  { key: 'bo', label: 'Browser + OAuth', on: ['browser', 'oauth'], color: '#0ea5e9' },
  { key: 'beo', label: 'All three surfaces', on: ['browser', 'endpoint', 'oauth'], color: '#10b981' },
]
const ACTIVITY = [
  { key: 'high', label: 'High (11+ apps)', min: 11, color: '#ef4444' },
  { key: 'medium', label: 'Medium (4–10 apps)', min: 4, color: '#f59e0b' },
  { key: 'low', label: 'Low (1–3 apps)', min: 1, color: '#10b981' },
]

const looseMatch = (a, b) => {
  const x = norm(a); const y = norm(b)
  return !!x && !!y && (x.includes(y) || y.includes(x))
}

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
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
const abs = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const dayKey = (iso) => String(iso).slice(0, 10)

// Counts per day across the loaded window, and the running total of first
// sightings — the two shapes the KPI cards plot. Days with no rows are still
// emitted so a quiet day reads as a gap in the bars rather than being skipped.
function dailySeries(stamps) {
  const byDay = new Map()
  for (const s of stamps) {
    const d = dayKey(s)
    if (d) byDay.set(d, (byDay.get(d) || 0) + 1)
  }
  const days = [...byDay.keys()].sort()
  if (!days.length) return { days: [], counts: [] }
  // Walk backwards from the newest day, so a window longer than the cap keeps the
  // RECENT end. Walking forwards kept the oldest 90 days, and callers that take
  // the last 14 entries as "the last 14 days" then plotted months-old data.
  //
  // The anchor is clamped to today, because either end of an unclamped walk is
  // hostage to a single bad timestamp: one row stamped next year would define the
  // window and push every real event outside it, exactly as one ancient row used
  // to when the walk ran forwards.
  const today = new Date().toISOString().slice(0, 10)
  const newest = days[days.length - 1] > today ? today : days[days.length - 1]
  const out = []
  const cursor = new Date(`${newest}T00:00:00Z`)
  const first = new Date(`${days[0]}T00:00:00Z`)
  while (cursor >= first && out.length < 90) {
    out.unshift(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return { days: out, counts: out.map((d) => byDay.get(d) || 0) }
}

const cumulative = (counts) => counts.reduce((acc, n) => [...acc, (acc[acc.length - 1] || 0) + n], [])

// Reco's AI Discovery page is one inventory. Airia sees the same estate through
// three surfaces, so this is a merge keyed on application name — now with the
// distributions the inventory implies drawn above it, each one a filter.
export default function AiDiscoveryBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [view, setView] = useState('apps')
  // One active cross-filter at a time: { dim, key }. Clicking the active mark
  // again clears it, which is what every chart's onSlice(null) does.
  const [filter, setFilter] = useState(null)
  const actions = useAppActions()

  const topApps = rowsOf(results['shadow-ai-top-apps'])
  const events = rowsOf(results['browser-events'])
  const endpointApps = rowsOf(results['endpoint-apps'])
  const grants = rowsOf(results['cloud-ai-platform'])
  const eventDomains = domainsFromEvents(events)
  const domainOf = (app) => appDomain(app, eventDomains)

  const aiGrantApps = [...new Set(grants.filter((g) => g.isAIService).map((g) => g.appName).filter(Boolean))]

  // ---- Per-app inventory: every surface's view of the app, plus its score. ----
  const inventory = useMemo(() => {
    const perApp = new Map()
    for (const e of events) {
      if (!e.sourceApplication) continue
      const r = perApp.get(e.sourceApplication) || { events: 0, blocked: 0, last: null, first: null, action: null }
      r.events += 1
      if (/block|deny/i.test(String(e.actionTaken || ''))) r.blocked += 1
      if (!r.last || e.timestamp > r.last) { r.last = e.timestamp; r.action = e.actionTaken }
      if (!r.first || e.timestamp < r.first) r.first = e.timestamp
      perApp.set(e.sourceApplication, r)
    }
    // One deduped set per app across all three violation ids — they are one
    // endpoint, so counting each id separately deducted for the same row twice.
    // Deduped once for the whole run, not once per app — and only when every
    // violation feed answered, so a single failed feed cannot turn its bucket
    // into a confident zero.
    const violationRows = violationsAvailable(results, feedAnswered) ? allViolationRows(results, rowsOf) : null
    const violationsFor = (app, domain) => (violationRows
      ? violationRows.filter((r) => rowMentions(r, app, domain))
      : null)

    return topApps.map((a) => {
      const app = a.sourceApplication
      const domain = domainOf(app)
      const seen = perApp.get(app) || { events: 0, blocked: 0, last: null, first: null, action: null }
      const ep = endpointApps.find((x) => looseMatch(x.name, app))
      const grantCount = grants.filter((g) => g.isAIService && rowMentions(g, app, domain)).length
      const risk = appRisk({
        events: seen.events,
        blocked: seen.blocked,
        ...violationBuckets(violationsFor(app, domain)),
        grants: grantCount,
        securityScore: ep?.securityScore,
      })
      const onEndpoint = Boolean(ep)
      const onOAuth = grantCount > 0 || aiGrantApps.some((g) => looseMatch(g, app))
      return {
        app,
        domain,
        users: a.uniqueUserCount || 0,
        events: a.eventCount ?? seen.events,
        blocked: seen.blocked,
        last: seen.last,
        first: seen.first,
        action: seen.action,
        category: ep?.type || ep?.provider || 'Uncategorised',
        securityScore: ep?.securityScore,
        onEndpoint,
        onOAuth,
        combo: onEndpoint && onOAuth ? 'beo' : onEndpoint ? 'be' : onOAuth ? 'bo' : 'b',
        risk,
      }
    })
  }, [topApps, events, endpointApps, grants, results])

  // ---- Users: who the surfaces saw, and how many apps each touches. ----
  const directory = new Map(rowsOf(results['users']).map((u) => [u.email, u]))
  const userRows = useMemo(() => {
    const byUser = new Map()
    const rec = (email) => {
      if (!byUser.has(email)) byUser.set(email, { email, apps: new Set(), events: 0, blocked: 0, lastSeen: null, first: null, grants: [] })
      return byUser.get(email)
    }
    for (const e of events) {
      if (!e.userEmail) continue
      const r = rec(e.userEmail)
      r.events += 1
      if (/block|deny/i.test(String(e.actionTaken || ''))) r.blocked += 1
      if (e.sourceApplication) r.apps.add(e.sourceApplication)
      if (!r.lastSeen || e.timestamp > r.lastSeen) r.lastSeen = e.timestamp
      if (!r.first || e.timestamp < r.first) r.first = e.timestamp
    }
    for (const g of grants) {
      if (!g.isAIService || !g.userIdentifier) continue
      rec(g.userIdentifier).grants.push(g.appName)
    }
    return [...byUser.values()]
      .map((u) => ({ ...u, activity: ACTIVITY.find((b) => u.apps.size >= b.min)?.key || 'low' }))
      .sort((a, b) => b.events - a.events)
  }, [events, grants])

  // ---- Series behind the KPI cards. ----
  const eventSeries = useMemo(() => dailySeries(events.map((e) => e.timestamp).filter(Boolean)), [events])
  const appArrivals = useMemo(() => dailySeries(inventory.map((a) => a.first).filter(Boolean)), [inventory])
  const userArrivals = useMemo(() => dailySeries(userRows.map((u) => u.first).filter(Boolean)), [userRows])

  const withinDays = (iso, n) => iso && (Date.now() - new Date(iso).getTime()) / 86400000 <= n
  const newApps = inventory.filter((a) => withinDays(a.first, 7)).length
  const newUsers = userRows.filter((u) => withinDays(u.first, 7)).length
  const windowDays = eventSeries.days.length

  // "New this week" only says something when the window is longer than a week
  // and some of the population predates it. When everything falls inside the
  // loaded window, "+18 of 18 new" is arithmetic, not a finding — so the card
  // states the window instead of implying a surge.
  const arrivalNote = (n, total) => {
    if (!windowDays) return 'no timestamps in the window'
    if (windowDays <= 7 || n === total) return `all first seen in the ${windowDays}d window`
    return n ? `+${nf.format(n)} first seen this week` : 'none new this week'
  }

  // Last seven days against the seven before them — inside the loaded window,
  // so it is a real comparison and not a stored baseline.
  const eventSplit = useMemo(() => {
    const c = eventSeries.counts
    // Both halves must be the same length or the ratio is meaningless. A 10-day
    // window used to compare 7 days against 3 and report the difference as growth.
    if (c.length < 14) return { reason: `needs 14 days in the window to compare — ${c.length} so far` }
    const last7 = c.slice(-7).reduce((n, v) => n + v, 0)
    const prior7 = c.slice(-14, -7).reduce((n, v) => n + v, 0)
    // A zero prior half has no ratio to state, which is a different fact from
    // too short a window — and where the recent half is busy it is the more
    // interesting one, so say which it is rather than blaming the window.
    if (!prior7) {
      return {
        reason: last7
          ? `first activity in this window — ${nf.format(last7)} events in 7d, none before`
          : 'no events in either 7d half',
      }
    }
    return { pct: ((last7 - prior7) / prior7) * 100, days: 7 }
  }, [eventSeries])

  // ---- Chart aggregates. ----
  const comboSlices = COMBOS.map((c) => ({
    key: c.key, label: c.label, color: c.color,
    value: inventory.filter((a) => a.combo === c.key).length,
  }))
  const riskItems = RISK_BANDS.map((b) => ({
    key: b.key, label: b.label, color: b.color,
    value: inventory.filter((a) => a.risk.band.key === b.key).length,
  }))
  const categoryItems = useMemo(() => {
    const by = new Map()
    for (const a of inventory) by.set(a.category, (by.get(a.category) || 0) + 1)
    const palette = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#94a3b8']
    return [...by.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 6)
      .map(([label, value], i) => ({ key: label, label, value, color: label === 'Uncategorised' ? '#cbd5e1' : palette[i % palette.length] }))
  }, [inventory])
  const activitySlices = ACTIVITY.map((b) => ({
    key: b.key, label: b.label, color: b.color,
    value: userRows.filter((u) => u.activity === b.key).length,
  }))

  const actionCounts = events.reduce((acc, e) => {
    const k = e.actionTaken || 'Unknown'
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})
  const actionSlices = Object.entries(actionCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({ key: label, label, value, color: ['#10b981', '#ef4444', '#f59e0b', '#94a3b8'][i % 4] }))

  // Gateway requests by country — the only geographic field in the catalog, and
  // it describes gateway traffic, not the browser users above it.
  const countryItems = useMemo(() => {
    const rows = rowsOf(results['gateway-monitoring'])
    const by = new Map()
    for (const r of rows) {
      const c = r.countryCode
      if (c) by.set(c, (by.get(c) || 0) + 1)
    }
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([label, value]) => ({ key: label, label, value, color: '#6366f1' }))
  }, [results])

  // ---- Cross-filtering. ----
  const set = (dim) => (key) => setFilter(key == null ? null : { dim, key })
  const activeFor = (dim) => (filter?.dim === dim ? filter.key : null)
  const filterLabel = filter && (
    filter.dim === 'combo' ? COMBOS.find((c) => c.key === filter.key)?.label
      : filter.dim === 'risk' ? `${RISK_BANDS.find((b) => b.key === filter.key)?.label} risk`
        : filter.dim === 'category' ? filter.key
          : filter.dim === 'activity' ? ACTIVITY.find((a) => a.key === filter.key)?.label
            : filter.key)

  const q = norm(query)
  const shownApps = inventory
    .filter((a) => !filter || (
      filter.dim === 'combo' ? a.combo === filter.key
        : filter.dim === 'risk' ? a.risk.band.key === filter.key
          : filter.dim === 'category' ? a.category === filter.key
            : true))
    .filter((a) => !q || norm(a.app).includes(q) || norm(a.domain).includes(q))
    .sort((a, b) => b.users - a.users)

  const shownUsers = userRows
    .filter((u) => !filter || filter.dim !== 'activity' || u.activity === filter.key)
    .filter((u) => !q || norm(u.email).includes(q) || [...u.apps].some((a) => norm(a).includes(q)))

  const maxUsers = Math.max(...inventory.map((a) => a.users), 1)
  const overrides = overrideCount(actions)
  const topAppsAnswered = feedAnswered(results['shadow-ai-top-apps'])

  return (
    <BetaShell betaId="ai-discovery" provenanceId="ai-discovery" hook={hook}
      title="AI App Discovery"
      subtitle="Real-time visibility into AI applications across browser, endpoint and OAuth surfaces — every distribution below is a filter on the inventory.">

      {/* ---------------- KPI band ---------------- */}
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Panel title="AI apps discovered">
          <div className="mt-1 flex items-end justify-between gap-2">
            <div>
              <div className="text-3xl font-semibold tabular-nums text-slate-900">{topAppsAnswered ? nf.format(inventory.length) : '—'}</div>
              <div className={`text-[11px] ${windowDays > 7 && newApps && newApps < inventory.length ? 'text-emerald-600' : 'text-slate-400'}`}>{arrivalNote(newApps, inventory.length)}</div>
            </div>
          </div>
          <div className="mt-2"><Sparkline values={cumulative(appArrivals.counts)} color="#6366f1" /></div>
        </Panel>

        <Panel title="People seen using AI">
          <div className="mt-1">
            <div className="text-3xl font-semibold tabular-nums text-slate-900">{feedAnswered(results['browser-events']) ? nf.format(userRows.length) : '—'}</div>
            <div className={`text-[11px] ${windowDays > 7 && newUsers && newUsers < userRows.length ? 'text-emerald-600' : 'text-slate-400'}`}>{arrivalNote(newUsers, userRows.length)}</div>
          </div>
          <div className="mt-2"><Sparkline values={cumulative(userArrivals.counts)} color="#0ea5e9" /></div>
        </Panel>

        <Panel title="Browser events">
          <div className="mt-1">
            <div className="text-3xl font-semibold tabular-nums text-slate-900">{feedAnswered(results['browser-events']) ? nf.format(popOf(results['browser-events'])) : '—'}</div>
            <div className={`text-[11px] ${eventSplit.pct == null ? 'text-slate-400' : eventSplit.pct > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
              {eventSplit.pct != null
                ? `${eventSplit.pct > 0 ? '↑' : '↓'} ${Math.abs(eventSplit.pct).toFixed(1)}% vs. prior ${eventSplit.days}d in window`
                : eventSplit.reason}
            </div>
          </div>
          <div className="mt-2"><MiniBars values={eventSeries.counts.slice(-14)} labels={eventSeries.days.slice(-14)} color="#6366f1" /></div>
        </Panel>

        <Panel title="OAuth grants to AI">
          <div className="mt-1 flex items-center justify-between gap-3">
            <div>
              <div className="text-3xl font-semibold tabular-nums text-slate-900">{feedAnswered(results['cloud-ai-platform']) ? nf.format(aiGrantApps.length) : '—'}</div>
              <div className="text-[11px] text-amber-700">
                {inventory.filter((a) => a.onOAuth).length} apps reach corporate data
              </div>
            </div>
            <Ring size={62} thickness={11}
              slices={[
                { key: 'ai', label: 'AI service', value: grants.filter((g) => g.isAIService).length, color: '#f59e0b' },
                { key: 'other', label: 'Other grant', value: grants.filter((g) => !g.isAIService).length, color: '#e2e8f0' },
              ]} />
          </div>
        </Panel>

        <Panel title="Traffic actions">
          <div className="mt-1 flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              {actionSlices.slice(0, 3).map((s) => (
                <div key={s.key} className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">{s.label}</span>
                  <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-800">{nf.format(s.value)}</span>
                </div>
              ))}
              {!actionSlices.length && <span className="text-[11px] text-slate-400">no events loaded</span>}
            </div>
            <Ring size={62} thickness={11} slices={actionSlices}
              centerValue={events.length ? nf.format(events.length) : undefined} />
          </div>
        </Panel>

        <Panel title="Agents">
          <div className="mt-1 flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums text-slate-900">{popOf(results['inventory-agents']) != null ? nf.format(popOf(results['inventory-agents'])) : '—'}</span>
              <span className="text-[11px] text-slate-400">registered in Airia</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums text-amber-700">{popOf(results['inventory-external-agents']) != null ? nf.format(popOf(results['inventory-external-agents'])) : '—'}</span>
              <span className="text-[11px] text-slate-400">discovered outside it</span>
            </div>
          </div>
        </Panel>
      </div>

      {/* ---------------- Distributions, each a filter ---------------- */}
      <div className="mb-3 grid gap-3 lg:grid-cols-2 2xl:grid-cols-4">
        <Panel title="Apps by discovery method" sub="Click a slice to filter the inventory.">
          {!topAppsAnswered ? <div className="py-10 text-center text-sm text-slate-400">Not read.</div> : (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              <Ring slices={comboSlices} size={132} thickness={19}
                centerValue={nf.format(inventory.length)} centerLabel="apps"
                onSlice={set('combo')} activeKey={activeFor('combo')} />
              <RingLegend slices={comboSlices} total={inventory.length}
                onSlice={set('combo')} activeKey={activeFor('combo')} />
            </div>
          )}
        </Panel>

        <Panel title="Apps by risk band" sub="100 minus the deductions the app report prints.">
          {!topAppsAnswered ? <div className="py-10 text-center text-sm text-slate-400">Not read.</div> : (
            <div className="mt-3">
              <VBars items={riskItems} onBar={set('risk')} activeKey={activeFor('risk')} height={124} />
            </div>
          )}
        </Panel>

        <Panel title="Top app categories" sub="From the endpoint agent's app type.">
          {!categoryItems.length ? <div className="py-10 text-center text-sm text-slate-400">Not read.</div> : (
            <div className="mt-3">
              <HBars items={categoryItems} onBar={set('category')} activeKey={activeFor('category')} suffix="apps" />
              {categoryItems.some((c) => c.key === 'Uncategorised') && (
                <p className="mt-2 text-[10px] text-amber-700">
                  Apps the endpoint agent never saw have no category — Airia carries none of its own.
                </p>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Users by activity level" sub="How many distinct AI apps each person touches.">
          {!userRows.length ? <div className="py-10 text-center text-sm text-slate-400">Not read.</div> : (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              <Ring slices={activitySlices} size={132} thickness={19}
                centerValue={nf.format(userRows.length)} centerLabel="people"
                onSlice={(k) => { setFilter(k == null ? null : { dim: 'activity', key: k }); if (k) setView('users') }}
                activeKey={activeFor('activity')} />
              <RingLegend slices={activitySlices} total={userRows.length}
                onSlice={(k) => { setFilter(k == null ? null : { dim: 'activity', key: k }); if (k) setView('users') }}
                activeKey={activeFor('activity')} />
            </div>
          )}
        </Panel>
      </div>

      {/* ---------------- Inventory + gateway geography ---------------- */}
      <div className="grid gap-3 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3">
            <div className="flex rounded-lg bg-slate-100 p-0.5">
              {[['apps', `Apps · ${nf.format(shownApps.length)}`], ['users', `Users · ${nf.format(shownUsers.length)}`]].map(([id, label]) => (
                <button key={id} onClick={() => setView(id)}
                  className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${view === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {label}
                </button>
              ))}
            </div>

            {filter && (
              <button onClick={() => setFilter(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100">
                {filterLabel}
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
              </button>
            )}

            {overrides > 0 && (
              <button onClick={clearActions}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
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

          {view === 'apps' && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-2.5 font-semibold">App</th>
                    <th className="px-3 py-2.5 font-semibold">Category</th>
                    <th className="px-3 py-2.5 font-semibold">Users</th>
                    <th className="px-3 py-2.5 font-semibold">Risk</th>
                    <th className="px-3 py-2.5 font-semibold">Discovery</th>
                    <th className="px-3 py-2.5 font-semibold">Last seen</th>
                    <th className="px-3 py-2.5 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {shownApps.length === 0 ? (
                    <tr><td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                      {inventory.length === 0 ? 'No apps observed.' : 'Nothing matches the current filter.'}
                    </td></tr>
                  ) : shownApps.map((a) => (
                    <tr key={a.app} onClick={() => navigate(`/insights/ai-discovery/${encodeURIComponent(a.app)}`)}
                      className="cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50"
                      title={`Open the full report for ${a.app}`}>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-3">
                          <AppIcon name={a.app} domain={a.domain} />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800">{a.app}</div>
                            {a.domain && <div className="truncate text-[11px] text-slate-400">{a.domain}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-500">{a.category === 'Uncategorised' ? <span className="text-slate-300">—</span> : a.category}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-8 shrink-0 tabular-nums text-slate-700">{nf.format(a.users)}</span>
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(a.users / maxUsers) * 100}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${a.risk.band.chip}`}
                          title={a.risk.deductions.map((d) => `${d.label}: −${d.points}`).join('\n')}>
                          {a.risk.band.label}
                          <span className="font-normal opacity-70">{a.risk.score}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-1">
                          {SURFACES.map((s) => {
                            const on = s.key === 'browser' || (s.key === 'endpoint' && a.onEndpoint) || (s.key === 'oauth' && a.onOAuth)
                            return <span key={s.key} title={`${s.label}: ${on ? 'saw it' : 'blind'}`}
                              className={`h-2 w-2 rounded-full ${on ? s.cls : 'bg-slate-200'}`} />
                          })}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        {a.last ? (
                          <div>
                            <div className="text-slate-700">{ago(a.last)}</div>
                            <div className="text-[11px] text-slate-400">{abs(a.last)}</div>
                          </div>
                        ) : <span className="text-slate-300" title="Older than the loaded window">not in window</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {a.action
                          ? <span className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ring-1 ${actionChip(a.action)}`}>{a.action}</span>
                          : <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === 'users' && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-2.5 font-semibold">User</th>
                    <th className="px-3 py-2.5 font-semibold">AI apps used</th>
                    <th className="px-3 py-2.5 font-semibold">Activity</th>
                    <th className="px-3 py-2.5 font-semibold">Events</th>
                    <th className="px-3 py-2.5 font-semibold">Blocked</th>
                    <th className="px-3 py-2.5 font-semibold">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {shownUsers.length === 0 ? (
                    <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">Nothing matches the current filter.</td></tr>
                  ) : shownUsers.map((u) => {
                    const person = directory.get(u.email)
                    const band = ACTIVITY.find((b) => b.key === u.activity)
                    return (
                      <tr key={u.email} onClick={() => navigate(`/insights/ai-discovery/user/${encodeURIComponent(u.email)}`)}
                        className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50">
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
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            {[...u.apps].slice(0, 6).map((a) => (
                              <Link key={a} to={`/insights/ai-discovery/${encodeURIComponent(a)}`} title={a} onClick={(e) => e.stopPropagation()}>
                                <AppIcon name={a} domain={domainOf(a)} className="h-6 w-6" />
                              </Link>
                            ))}
                            {u.apps.size > 6 && <span className="text-[11px] text-slate-400">+{u.apps.size - 6}</span>}
                            {u.apps.size === 0 && <span className="text-[11px] text-slate-400">grant only</span>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                            <span className="h-2 w-2 rounded-full" style={{ background: band?.color }} />
                            {nf.format(u.apps.size)} apps
                          </span>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-600">{nf.format(u.events)}</td>
                        <td className="px-3 py-2.5">
                          {u.blocked ? <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-600 ring-1 ring-red-200">{u.blocked}</span> : <span className="text-slate-300">0</span>}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500">{u.lastSeen ? (daysSince(u.lastSeen) === 0 ? 'today' : `${daysSince(u.lastSeen)}d ago`) : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {aiGrantApps.length > 0 && (
            <div className="border-t border-slate-200 px-5 py-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">OAuth-connected AI apps</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {aiGrantApps.map((g) => <span key={g} className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">{g}</span>)}
              </div>
            </div>
          )}
        </div>

        <Panel title="Gateway requests by country"
          sub="The one geographic field in the catalog — it describes gateway traffic, not the browser users above.">
          {!countryItems.length ? (
            <div className="py-10 text-center text-sm text-slate-400">
              {feedAnswered(results['gateway-monitoring']) ? 'No country code on the loaded rows.' : 'Gateway feed not read.'}
            </div>
          ) : (
            <div className="mt-3">
              <HBars items={countryItems} labelWidth="w-10" suffix="req" />
            </div>
          )}
          <p className="mt-3 text-[10px] text-amber-700">
            Browser events carry no IP or geography, so per-user location cannot be shown. No feed in the catalog has latitude or longitude, so there is no map to draw.
          </p>
        </Panel>
      </div>

      <GapNote>
        Reco's Authorization column (IT Approved / To Review / Sanctioned) has no Airia counterpart — no discovered-app feed carries a sanction state, so the Action column shows the browser extension's actual traffic action instead. Risk is the app report's own 100-minus-deductions score, so a band here and the score there always agree. First-seen and the per-day series come from event timestamps inside the loaded window, which means an app older than the window reads as arriving at the window edge.
      </GapNote>
    </BetaShell>
  )
}
