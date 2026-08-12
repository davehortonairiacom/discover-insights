import { Link, useParams } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import AppIcon, { normApp as norm, domainsFromEvents, appDomain } from '../../components/AppIcon'
import LineageGraph from '../../components/LineageGraph'
import Kpi from '../../components/Kpi'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince } from '../../lib/useDashboardFeeds'
import { useAppActions, setAction, actionFor, clearActions, overrideCount } from '../../lib/appActions'
import { rowMentions, whenOf, severityOf, summaryOf, sevChip } from '../../lib/findings'
import { airiaFetch, pick } from '../../lib/airia'

const nf = new Intl.NumberFormat()
const FEEDS = ['browser-events', 'users', 'cloud-ai-platform', 'endpoint-apps',
  'mcp-tools', 'mcp-request-log', 'dlp-violations', 'security-violations', 'responsible-ai-violations', 'cost-users']

const ago = (iso) => {
  const d = daysSince(iso)
  if (d == null) return '—'
  if (d === 0) return 'today'
  return `${d}d ago`
}
const abs = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

// Per-user drill-in: the applications this person touches, how recently and
// how often, the services behind them as a lineage graph, and the identity
// hygiene the competitor surfaces user-side (former employee, inactive admin,
// IdP provenance). With a live connection the event set is fetched
// server-filtered via /v1/ShadowAiEvents?UserIds=… rather than sifted from
// one page.
export default function UserDetailBeta() {
  const { email: emailParam } = useParams()
  const email = decodeURIComponent(emailParam || '')
  const actions = useAppActions()

  const hook = useDashboardFeeds(FEEDS, {
    allowDemo: true,
    // Server-side per-user events: resolve the directory id for this email,
    // then ask the API for that user's events directly.
    extra: async (signal) => {
      const usersJson = await airiaFetch('/v1/Users', { query: { pageNumber: 1, pageSize: 50 }, signal })
      const u = pick(usersJson, 'items').find((x) => x.email === email)
      if (!u?.id) return null
      const ev = await airiaFetch('/v1/ShadowAiEvents', {
        query: { Page: 1, PageSize: 100, Descending: true, SortBy: 'timestamp', UserIds: u.id }, signal,
      })
      return { events: pick(ev, 'events'), total: ev?.pagination?.totalItems ?? null }
    },
  })
  const { results, extras } = hook

  const person = rowsOf(results['users']).find((u) => u.email === email)
  const windowEvents = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(windowEvents)
  const serverFiltered = Boolean(extras?.events?.length)
  const userEvents = serverFiltered ? extras.events : windowEvents.filter((e) => e.userEmail === email)

  // ---- Applications: frequency and recency per app. ----
  const byApp = new Map()
  for (const e of userEvents) {
    const app = e.sourceApplication
    if (!app) continue
    const r = byApp.get(app) || { name: app, events: 0, blocked: 0, lastSeen: null }
    r.events += 1
    if (/block|deny/i.test(String(e.actionTaken || ''))) r.blocked += 1
    if (!r.lastSeen || new Date(e.timestamp) > new Date(r.lastSeen)) r.lastSeen = e.timestamp
    byApp.set(app, r)
  }
  const appsUsed = [...byApp.values()].sort((a, b) => b.events - a.events)
  const maxAppEvents = appsUsed[0]?.events || 1
  const domainOf = (app) => appDomain(app, eventDomains)

  // Window span, for turning counts into a rate.
  const stamps = userEvents.map((e) => new Date(e.timestamp)).filter((d) => !Number.isNaN(+d))
  const spanDays = stamps.length > 1 ? Math.max(1, (Math.max(...stamps) - Math.min(...stamps)) / 86400000) : 1
  const perWeek = (n) => (n / (spanDays / 7)).toFixed(spanDays > 14 ? 1 : 0)

  const grants = rowsOf(results['cloud-ai-platform']).filter((g) => g.isAIService && g.userIdentifier === email)
  const grantForApp = (app) => grants.find((g) => rowMentions(g, app, domainOf(app)))
  const endpointApps = rowsOf(results['endpoint-apps'])
  const onEndpoint = (app) => endpointApps.some((a) => { const d = norm(a.name); const n = norm(app); return d && n && (d.includes(n) || n.includes(d)) })

  // ---- Lineage: apps in the middle, MCP services and grants behind them. ----
  const mcpTools = rowsOf(results['mcp-tools'])
  const myCalls = rowsOf(results['mcp-request-log']).filter((c) => c.userId === email)
  const calledDirectly = new Set(myCalls.map((c) => c.assetName).filter(Boolean))
  const services = []
  for (const t of mcpTools) {
    const viaApps = appsUsed.filter((a) => rowMentions(t, a.name, domainOf(a.name))).map((a) => a.name)
    const direct = [...calledDirectly].some((n) => norm(n) && norm(t.name) && (norm(n).includes(norm(t.name)) || norm(t.name).includes(norm(n))))
    if (viaApps.length || direct) services.push({ id: `mcp-${t.id || t.name}`, name: t.name, kind: 'mcp', viaApps, direct })
  }
  for (const g of grants) {
    const via = appsUsed.find((a) => rowMentions(g, a.name, domainOf(a.name)))
    services.push({ id: `grant-${g.id || g.appName}`, name: g.appName, kind: 'grant', viaApps: via ? [via.name] : [], direct: !via })
  }

  // ---- Findings mentioning this user + their blocked events. ----
  const matched = (id) => (results[id]?.status === 'ok' ? rowsOf(results[id]).filter((r) => rowMentions(r, email, null)) : [])
  const findings = [
    ...matched('dlp-violations').map((r) => ({ kind: 'DLP', severity: severityOf(r) || 'High', when: whenOf(r), summary: summaryOf(r) })),
    ...matched('security-violations').map((r) => ({ kind: 'Security', severity: severityOf(r) || 'High', when: whenOf(r), summary: summaryOf(r) })),
    ...matched('responsible-ai-violations').map((r) => ({ kind: 'Responsible AI', severity: severityOf(r) || 'Medium', when: whenOf(r), summary: summaryOf(r) })),
  ].sort((a, b) => new Date(b.when || 0) - new Date(a.when || 0))

  const totalBlocked = appsUsed.reduce((n, a) => n + a.blocked, 0)
  const cost = rowsOf(results['cost-users']).find((c) => c.userId === person?.id)
  const staleAdmin = person && /admin/i.test(JSON.stringify(person.roles ?? '')) && (!person.lastLogin || daysSince(person.lastLogin) > 30)
  const userOverrides = overrideCount(actions) && Object.keys(actions).filter((k) => k.endsWith(`|${email}`)).length

  const displayName = person ? `${person.firstName} ${person.lastName}` : email

  return (
    <BetaShell betaId="ai-discovery" hook={hook}
      backTo="/insights/ai-discovery" backLabel="AI App Discovery"
      title={displayName}
      subtitle={`What ${displayName} touches across the AI estate — how recently, how often, and through which services.`}>

      {/* Identity card — the user-side flags the competitor leads with. */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
          {(person ? `${person.firstName?.[0] || ''}${person.lastName?.[0] || ''}` : email.slice(0, 2)).toUpperCase()}
        </span>
        <div className="text-sm text-slate-500">{email}</div>
        <div className="flex flex-wrap gap-1.5">
          {person?.isActive === false && <span className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600 ring-1 ring-red-200" title="Deactivated directory account still appearing in the estate — the 'former employee with access' pattern">Deactivated</span>}
          {person && /admin/i.test(JSON.stringify(person.roles ?? '')) && <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ring-1 ${staleAdmin ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-slate-50 text-slate-600 ring-slate-200'}`} title={staleAdmin ? 'Admin with no login in 30 days — the inactive-admin pattern' : 'Admin role'}>{staleAdmin ? 'Inactive admin' : 'Admin'}</span>}
          {person?.isIdpProvisioned && <span className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200" title="Provisioned by the identity provider — the IdP discovery method">From IdP</span>}
          {person?.lastLogin && <span className="rounded bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500 ring-1 ring-slate-200">last login {ago(person.lastLogin)}</span>}
          {!person && results['users'] && <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700 ring-1 ring-amber-200">not in the loaded directory page</span>}
          {userOverrides > 0 && <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">{userOverrides} override{userOverrides === 1 ? '' : 's'}</span>}
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Kpi label="AI apps used" value={nf.format(appsUsed.length)} sub={serverFiltered ? 'server-filtered events' : 'loaded event window'} />
        <Kpi label="Events" value={nf.format(userEvents.length)}
          sub={serverFiltered && extras?.total != null ? `of ${nf.format(extras.total)} all-time` : `~${Math.round(spanDays)}d window`}
          hint={serverFiltered ? 'Fetched via /v1/ShadowAiEvents?UserIds=… — filtered by the server, not sifted from one page' : 'From the latest loaded page of events only'} />
        <Kpi label="Blocked" value={nf.format(totalBlocked)} tone={totalBlocked ? 'warn' : 'ok'} sub="events stopped by policy" />
        <Kpi label="OAuth grants" value={nf.format(grants.length)} tone={grants.length ? 'warn' : undefined} sub="AI services holding tokens" />
        <Kpi label="Findings" value={nf.format(findings.length)} tone={findings.length ? 'bad' : 'ok'} sub="violations naming this user" />
        <Kpi label="Executions, 30d" value={cost ? nf.format(cost.totalExecutions || 0) : '—'} sub={cost ? `${nf.format(cost.uniqueAgents || 0)} Airia agents` : 'no per-user rollup match'} />
      </div>

      <Panel title="Applications" className="mb-4"
        sub={`Every app this user touched — recency and rate over ${serverFiltered ? 'their server-filtered history' : 'the loaded window'}.`}>
        {appsUsed.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">No application events for this user in the loaded windows.</div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Application</th>
                  <th className="px-3 py-2 font-semibold">Usage</th>
                  <th className="px-3 py-2 font-semibold">Frequency</th>
                  <th className="px-3 py-2 font-semibold">Last Accessed</th>
                  <th className="px-3 py-2 font-semibold">Surfaces</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {appsUsed.map((a) => {
                  const grant = grantForApp(a.name)
                  const act = actionFor(actions, a.name, email)
                  const btn = 'rounded-md px-2 py-1 text-[11px] font-semibold ring-1 transition-colors'
                  return (
                    <tr key={a.name} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3">
                        <Link to={`/insights/ai-discovery/${encodeURIComponent(a.name)}`} className="flex items-center gap-2.5 hover:opacity-80">
                          <AppIcon name={a.name} domain={domainOf(a.name)} className="h-7 w-7" />
                          <span className="truncate font-medium text-slate-800">{a.name}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="w-8 shrink-0 tabular-nums text-slate-700">{nf.format(a.events)}</span>
                          <div className="w-24"><Bar value={a.events} max={maxAppEvents} /></div>
                          {a.blocked > 0 && <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-600">{a.blocked} blocked</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600">~{perWeek(a.events)}/wk</td>
                      <td className="px-3 py-2">
                        <span className="text-slate-700" title={abs(a.lastSeen)}>{ago(a.lastSeen)}</span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="mr-1 inline-flex rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-sky-200">Browser</span>
                        {onEndpoint(a.name) && <span className="mr-1 inline-flex rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-200">Endpoint</span>}
                        {grant && <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200" title={grant.appName}>OAuth</span>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap justify-end gap-1">
                          {act.revoked && <span className="self-center rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-red-200">revoked</span>}
                          {act.blockedBrowser && <span className="self-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">blocked</span>}
                          {grant && !act.revoked && (
                            <button onClick={() => setAction(a.name, email, { revoked: true })}
                              className={`${btn} bg-red-50 text-red-700 ring-red-200 hover:bg-red-100`}
                              title={`Revoke the OAuth token behind "${grant.appName}" (recorded locally)`}>Revoke</button>
                          )}
                          {!act.blockedBrowser && (
                            <button onClick={() => setAction(a.name, email, { blockedBrowser: true })}
                              className={`${btn} bg-amber-50 text-amber-700 ring-amber-200 hover:bg-amber-100`}
                              title="Block this app for this user in the browser extension (recorded locally)">Block</button>
                          )}
                          {(act.revoked || act.blockedBrowser || act.blockedEndpoint) && (
                            <button onClick={() => setAction(a.name, email, { revoked: false, blockedBrowser: false, blockedEndpoint: false })}
                              className={`${btn} bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100`} title="Undo the local overrides for this app">Undo</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {!serverFiltered && (
          <GapNote>
            Frequency and recency here come from the loaded event window{results['browser-events'] ? '' : 's'}. With a live connection this page asks the server for the user's own events (/v1/ShadowAiEvents?UserIds=…), so the rate is computed over their real history rather than one shared page.
          </GapNote>
        )}
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Lineage" className="lg:col-span-2"
          sub="This user, the apps they touch, and the services behind those apps. Click an app — Claude, say — to focus the MCP services and grants connected to it.">
          <div className="mt-3">
            <LineageGraph userLabel={displayName} apps={appsUsed.slice(0, 8).map((a) => ({ name: a.name, domain: domainOf(a.name), events: a.events }))} services={services} />
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            Edges: app→service ties come from MCP tool names, endpoints, and providers mentioning the app; dashed lines are MCP services this user calls directly (their requests in the MCP gateway log). Line weight follows event volume.
          </div>
        </Panel>

        <Panel title={`Findings${findings.length ? ` · ${findings.length}` : ''}`}
          sub="Violations naming this user across the DLP, security, and responsible-AI feeds.">
          {findings.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No violation names this user in the loaded windows.</div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {findings.slice(0, 8).map((f, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <span className={`w-16 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-medium ring-1 ${sevChip(f.severity)}`}>{f.severity}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-slate-700">{f.summary}</div>
                    <div className="text-[11px] text-slate-400">{f.kind}{f.when ? ` · ${new Date(f.when).toLocaleString()}` : ''}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <GapNote>
            Matched by email string because the violation feeds' field names are unconfirmed — a feed that references users by id would need the directory join instead.
          </GapNote>
        </Panel>
      </div>

      {userOverrides > 0 && (
        <button onClick={clearActions}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          title="Remove every locally-recorded revoke/block override">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /></svg>
          Clear overrides
        </button>
      )}
    </BetaShell>
  )
}
