import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import AppIcon, { normApp as norm, domainsFromEvents, appDomain } from '../../components/AppIcon'
import Radar from '../../components/Radar'
import McpSheet, { callsForTool, callFailed } from '../../components/McpSheet'
import { Panel, GapNote } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince, answered as feedAnswered } from '../../lib/useDashboardFeeds'
import { useAppActions, setAction, actionFor, clearActions, overrideCount } from '../../lib/appActions'
import { rowMentions, whenOf, severityOf, summaryOf, sevChip, allViolationRows, violationsAvailable, kindOf, FEED_FOR_KIND, DEFAULT_SEV_FOR_KIND } from '../../lib/findings'
import { appRisk, violationBuckets } from '../../lib/appRisk'
import { useSanctions, sanctionFor } from '../../lib/sanctions'
import { airiaFetch } from '../../lib/airia'

const nf = new Intl.NumberFormat()
const FEEDS = ['shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'cloud-ai-platform', 'users',
  'dlp-violations', 'security-violations', 'responsible-ai-violations', 'mcp-tools', 'mcp-request-log']

// The OWASP Top 10 for LLM Applications (2025), each axis tied to the Airia
// signal that can observe it — or marked as having none. The radar shows what
// the estate can actually see, not a score invented to fill the shape.
const OWASP = [
  { id: 'LLM01', label: 'Prompt Injection', signal: 'security' },
  { id: 'LLM02', label: 'Sensitive Data', signal: 'dlp' },
  { id: 'LLM03', label: 'Supply Chain', signal: null },
  { id: 'LLM04', label: 'Poisoning', signal: null },
  { id: 'LLM05', label: 'Output Handling', signal: 'rai' },
  { id: 'LLM06', label: 'Agency', signal: 'oauth' },
  { id: 'LLM07', label: 'Prompt Leakage', signal: null },
  { id: 'LLM08', label: 'Embeddings', signal: null },
  { id: 'LLM09', label: 'Misinfo', signal: null },
  { id: 'LLM10', label: 'Consumption', signal: 'volume' },
]

// Per-app detailed insights, modeled on the competitor's app report: a general
// score with its formula printed, the OWASP LLM Top-10 radar filled only by
// observable signals, the app's MCP services, and a findings list that folds in
// the DLP log filtered to this app.
export default function AppDetailBeta() {
  const { app: appParam } = useParams()
  const app = decodeURIComponent(appParam || '')
  const hook = useDashboardFeeds(FEEDS, {
    allowDemo: true,
    // Server-side per-app user analytics (verified by probe against the live
    // spec): all-time users of this app with event counts and last access,
    // instead of whatever the one loaded event page happens to contain.
    extra: async (signal) => {
      const j = await airiaFetch(`/v1/ShadowAiEvents/analytics/top-app-users/${encodeURIComponent(app)}`, { signal })
      return { topUsers: Array.isArray(j?.users) ? j.users : null }
    },
  })
  const { results, extras } = hook
  const [search, setSearch] = useState('')
  const [tool, setTool] = useState(null)
  const [allTools, setAllTools] = useState(false)
  const actions = useAppActions()
  const sanction = sanctionFor(useSanctions(), app)

  const topApps = rowsOf(results['shadow-ai-top-apps'])
  const appRow = topApps.find((a) => a.sourceApplication === app)
  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const domain = appDomain(app, eventDomains)

  const appEvents = events.filter((e) => e.sourceApplication === app)
  const blockedEvents = appEvents.filter((e) => /block|deny/i.test(String(e.actionTaken || '')))
  const lastSeen = appEvents.map((e) => e.timestamp).sort().at(-1)

  const ep = rowsOf(results['endpoint-apps']).find((a) => {
    const d = norm(a.name); const n = norm(app)
    return d && n && (d.includes(n) || n.includes(d))
  })
  const oauthGrants = rowsOf(results['cloud-ai-platform'])
    .filter((g) => g.isAIService && rowMentions(g, app, domain))

  // Violation feeds are documented-not-confirmed; a failed load is reported as
  // "unavailable", which is a different claim from "no findings".
  const matched = (id) => (results[id]?.status === 'ok' ? rowsOf(results[id]).filter((r) => rowMentions(r, app, domain)) : null)
  const dlp = matched('dlp-violations')
  const sec = matched('security-violations')
  const rai = matched('responsible-ai-violations')

  // ---- General score: start at 100, subtract printed deductions. The rule
  // lives in lib/appRisk so the discovery inventory buckets apps by the same
  // number this page explains. ----
  // The three violation ids are one endpoint, so `dlp` and `sec` hold the same
  // rows. Deduplicate before scoring or a single finding is deducted twice.
  // Every violation feed must have answered, not just one of them: the deduped
  // set spans all three ids, so a partial answer would count what came back and
  // print `0` for the buckets whose feed failed.
  const matchedViolations = violationsAvailable(results, feedAnswered)
    ? allViolationRows(results, rowsOf).filter((r) => rowMentions(r, app, domain))
    : null
  const { score, deductions, flagged } = appRisk({
    events: appEvents.length,
    blocked: blockedEvents.length,
    ...violationBuckets(matchedViolations),
    grants: oauthGrants.length,
    securityScore: ep?.securityScore,
  })
  const scoreTone = score >= 80 ? 'text-emerald-600' : score >= 60 ? 'text-amber-600' : 'text-red-600'

  // ---- Radar values: normalise each observable axis against the max count. ----
  // Counted off the deduped set and classified per row, for the same reason the
  // score is — three axes fed by three ids that return the same rows would draw
  // an identical value on each and call it three separate observations.
  const byKind = (k) => (matchedViolations || []).filter((r) => kindOf(r) === k).length
  const counts = {
    security: byKind('Security'), dlp: byKind('DLP'), rai: byKind('Responsible AI'),
    oauth: oauthGrants.length,
    volume: topApps.length ? (appRow?.eventCount || 0) / Math.max(...topApps.map((a) => a.eventCount || 0), 1) : 0,
  }
  const maxCount = Math.max(counts.security, counts.dlp, counts.rai, counts.oauth, 1)
  const axes = OWASP.map((o) => ({
    label: o.label,
    muted: o.signal == null,
    value: o.signal == null ? 0 : o.signal === 'volume' ? counts.volume : counts[o.signal] / maxCount,
    detail: o.signal == null
      ? `${o.id} — no Airia feed observes this category`
      : `${o.id} — ${o.signal === 'volume' ? 'event volume relative to the busiest app' : `${counts[o.signal]} matched record${counts[o.signal] === 1 ? '' : 's'}`}`,
  }))

  // ---- Users of this app: everyone its events saw, plus OAuth grantees. The
  // grant is what makes "revoke token" possible — no OAuth surface, no revoke.
  const directory = new Map(rowsOf(results['users']).map((u) => [u.email, u]))
  const byUser = new Map()
  for (const e of appEvents) {
    if (!e.userEmail) continue
    const r = byUser.get(e.userEmail) || { email: e.userEmail, events: 0, blocked: 0, lastSeen: null, grant: null }
    r.events += 1
    if (/block|deny/i.test(String(e.actionTaken || ''))) r.blocked += 1
    if (!r.lastSeen || new Date(e.timestamp) > new Date(r.lastSeen)) r.lastSeen = e.timestamp
    byUser.set(e.userEmail, r)
  }
  for (const g of oauthGrants) {
    if (!g.userIdentifier) continue
    const r = byUser.get(g.userIdentifier) || { email: g.userIdentifier, events: 0, blocked: 0, lastSeen: null, grant: null }
    r.grant = g
    byUser.set(g.userIdentifier, r)
  }
  // Merge the server's all-time per-app analytics (top-app-users) where the
  // loaded directory page can resolve its GUIDs to an email — those rows stop
  // being window floors and become server-verified figures.
  const topUsers = extras?.topUsers || null
  let unresolvedTopUsers = 0
  if (topUsers) {
    const emailById = new Map(rowsOf(results['users']).map((u) => [u.id, u.email]))
    for (const t of topUsers) {
      const email = emailById.get(t.userId)
      if (!email) { unresolvedTopUsers += 1; continue }
      const r = byUser.get(email) || { email, events: 0, blocked: 0, lastSeen: null, grant: null }
      r.events = Math.max(r.events, t.eventCount || 0)
      if (t.lastAccessed && (!r.lastSeen || new Date(t.lastAccessed) > new Date(r.lastSeen))) r.lastSeen = t.lastAccessed
      byUser.set(email, r)
    }
  }
  const appUsers = [...byUser.values()].sort((a, b) => b.events - a.events)
  const appOverrides = overrideCount(actions, app)

  // ---- MCP services: tools whose name, endpoint, or provider ties to the app. ----
  const mcpTools = rowsOf(results['mcp-tools'])
  const mcpMatched = mcpTools.filter((t) => rowMentions(t, app, domain))
  const mcpShown = allTools ? mcpTools : mcpMatched
  const mcpCalls = rowsOf(results['mcp-request-log'])
  const callsFor = (t) => callsForTool(mcpCalls, t)

  // ---- Findings: violations matched to the app + its blocked browser events. ----
  // One row, one entry: built from the deduped set and labelled from each row's
  // own type, so a live tenant returning the same rows for all three ids does
  // not list every finding three times under three different names.
  const findings = [
    ...(matchedViolations || []).map((r) => {
      const kind = kindOf(r) || 'Policy'
      return {
        kind,
        severity: severityOf(r) || DEFAULT_SEV_FOR_KIND[kind] || 'High',
        when: whenOf(r),
        summary: summaryOf(r),
        href: `/feeds/${FEED_FOR_KIND[kind] || 'dlp-violations'}`,
      }
    }),
    ...blockedEvents.map((e) => ({ kind: 'Browser', severity: 'Medium', when: e.timestamp, summary: `${e.actionTaken}: ${e.httpMethod || ''} ${e.domain || ''} (${e.userEmail || 'unknown user'})`.trim(), href: '/feeds/browser-events' })),
  ]
    .filter((f) => !search || JSON.stringify(f).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => new Date(b.when || 0) - new Date(a.when || 0))

  return (
    <BetaShell betaId="ai-discovery" hook={hook}
      backTo="/insights/ai-discovery" backLabel="AI App Discovery"
      title={app || 'Application'}
      subtitle={`Detailed insights for ${app} — posture score, OWASP LLM coverage, MCP services, and findings across the violation feeds.`}>

      <div className="mb-4 flex items-center gap-3">
        <AppIcon name={app} domain={domain} className="h-10 w-10" />
        <div className="text-sm text-slate-500">
          {domain && <span className="mr-3">{domain}</span>}
          {appRow && <span className="mr-3">{nf.format(appRow.uniqueUserCount || 0)} users · {nf.format(appRow.eventCount || 0)} events</span>}
          {lastSeen && <span>last seen {daysSince(lastSeen) === 0 ? 'today' : `${daysSince(lastSeen)}d ago`}</span>}
          {!appRow && feedAnswered(results['shadow-ai-top-apps']) && <span className="text-amber-600">not in the top-apps window</span>}
        </div>
        {sanction && (
          <Link to="/insights/shadow-governed" title="From the local sanction register — set on Shadow vs Governed"
            className={`rounded px-2 py-0.5 text-[11px] font-semibold ring-1 ${sanction.state === 'sanctioned' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : sanction.state === 'blocked' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-sky-50 text-sky-700 ring-sky-200'}`}>
            {sanction.state === 'sanctioned' ? 'Sanctioned' : sanction.state === 'blocked' ? 'Blocked' : `Diverted → ${sanction.divertTo}`}
          </Link>
        )}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="General score" sub={`${deductions.length} signals evaluated · ${flagged} flagged`}>
          <div className={`mt-3 text-5xl font-semibold tabular-nums ${scoreTone}`}>{score}%</div>
          <div className="relative mt-3 h-2 w-full rounded-full bg-gradient-to-r from-red-400 via-amber-300 to-emerald-400">
            <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-700 shadow" style={{ left: `${score}%` }} />
          </div>
          {/* The formula, printed — a score no one can interrogate is an opinion with decimals. */}
          <div className="mt-4 space-y-1 text-[11px] text-slate-500">
            {deductions.map((d) => (
              <div key={d.label} className="flex justify-between gap-2">
                <span>{d.label}</span>
                <span className={`shrink-0 tabular-nums ${d.points ? 'text-red-500' : 'text-slate-300'}`}>−{d.points}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="OWASP Top 10 for LLM" sub="Axes filled only where an Airia feed observes the category; grey axes have no signal.">
          <Radar axes={axes} />
        </Panel>

        <Panel title="Insights" sub="What the feeds say about this app.">
          <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
            {appRow && <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />Reaches {nf.format(appRow.uniqueUserCount || 0)} users — {Math.round(((appRow.eventCount || 0) / Math.max(topApps.reduce((n, a) => n + (a.eventCount || 0), 0), 1)) * 100)}% of observed browser AI activity.</li>}
            <li className="flex gap-2"><span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${blockedEvents.length ? 'bg-red-400' : 'bg-emerald-400'}`} />{blockedEvents.length ? `${blockedEvents.length} of ${appEvents.length} events in the window were blocked.` : appEvents.length ? `None of its ${appEvents.length} events in the window were blocked.` : 'No events in the loaded window.'}</li>
            <li className="flex gap-2"><span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${ep ? 'bg-violet-400' : 'bg-slate-300'}`} />{ep ? `Present on managed endpoints (security score ${ep.securityScore || 'unrated'}).` : 'Not seen by the endpoint agent.'}</li>
            <li className="flex gap-2"><span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${oauthGrants.length ? 'bg-amber-400' : 'bg-slate-300'}`} />{oauthGrants.length ? `${oauthGrants.length} OAuth grant change${oauthGrants.length === 1 ? '' : 's'} tie it to corporate data.` : 'No OAuth grants tie it to corporate data.'}</li>
            <li className="flex gap-2"><span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${mcpMatched.length ? 'bg-sky-400' : 'bg-slate-300'}`} />{mcpMatched.length ? `${mcpMatched.length} registered MCP service${mcpMatched.length === 1 ? '' : 's'} reference it.` : 'No registered MCP service references it.'}</li>
          </ul>
        </Panel>
      </div>

      <Panel title={`Users of ${app}${appUsers.length ? ` · ${appUsers.length}` : ''}`} className="mb-4"
        sub={topUsers
          ? `Server-verified: /v1/ShadowAiEvents/analytics/top-app-users reports ${nf.format(topUsers.length)} all-time user${topUsers.length === 1 ? '' : 's'} of this app${unresolvedTopUsers ? ` (${unresolvedTopUsers} not resolvable from the loaded directory page)` : ''}. Revoke needs an OAuth grant; endpoint block needs the app on a managed device.`
          : 'Everyone the surfaces saw touching this app. Revoke needs an OAuth grant; endpoint block needs the app on a managed device.'}
        right={appOverrides > 0 && (
          <button onClick={clearActions}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            title="Remove every locally-recorded revoke/block override">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /></svg>
            Clear overrides
          </button>
        )}>
        {appUsers.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">No user of this app appears in the loaded windows.</div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-semibold">User</th>
                  <th className="px-3 py-2 font-semibold">Discovery</th>
                  <th className="px-3 py-2 font-semibold">Events</th>
                  <th className="px-3 py-2 font-semibold">Blocked</th>
                  <th className="px-3 py-2 font-semibold">Last Seen</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {appUsers.map((u) => {
                  const person = directory.get(u.email)
                  const a = actionFor(actions, app, u.email)
                  const btn = 'rounded-md px-2 py-1 text-[11px] font-semibold ring-1 transition-colors'
                  return (
                    <tr key={u.email} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">
                            {(person ? `${person.firstName?.[0] || ''}${person.lastName?.[0] || ''}` : u.email.slice(0, 2)).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-800">{person ? `${person.firstName} ${person.lastName}` : u.email}</div>
                            {person && <div className="truncate text-[11px] text-slate-400">{u.email}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {u.events > 0 && <span className="mr-1 inline-flex rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-sky-200">Browser</span>}
                        {u.grant && <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200" title={u.grant.appName}>OAuth</span>}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-600">{nf.format(u.events)}</td>
                      <td className="px-3 py-2">{u.blocked ? <span className="text-red-600 tabular-nums">{u.blocked}</span> : <span className="text-slate-300">0</span>}</td>
                      <td className="px-3 py-2 text-xs text-slate-500">{u.lastSeen ? (daysSince(u.lastSeen) === 0 ? 'today' : `${daysSince(u.lastSeen)}d ago`) : '—'}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {a.revoked && <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-red-200">token revoked</span>}
                          {a.blockedBrowser && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">browser blocked</span>}
                          {a.blockedEndpoint && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-200">endpoint blocked</span>}
                          {!a.revoked && !a.blockedBrowser && !a.blockedEndpoint && <span className="text-[11px] text-slate-300">—</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1">
                          {u.grant ? (
                            <button onClick={() => setAction(app, u.email, { revoked: !a.revoked })}
                              className={`${btn} ${a.revoked ? 'bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100' : 'bg-red-50 text-red-700 ring-red-200 hover:bg-red-100'}`}
                              title={a.revoked ? 'Undo the local revoke override' : `Revoke the OAuth token behind "${u.grant.appName}" (recorded locally)`}>
                              {a.revoked ? 'Undo revoke' : 'Revoke token'}
                            </button>
                          ) : (
                            <span className="cursor-not-allowed rounded-md px-2 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-slate-100"
                              title="No OAuth grant discovered for this user — nothing to revoke">Revoke token</span>
                          )}
                          <button onClick={() => setAction(app, u.email, { blockedBrowser: !a.blockedBrowser })}
                            className={`${btn} ${a.blockedBrowser ? 'bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100' : 'bg-amber-50 text-amber-700 ring-amber-200 hover:bg-amber-100'}`}
                            title={a.blockedBrowser ? 'Undo the local browser-block override' : 'Block this app for this user in the browser extension (recorded locally)'}>
                            {a.blockedBrowser ? 'Undo block' : 'Block in browser'}
                          </button>
                          {ep ? (
                            <button onClick={() => setAction(app, u.email, { blockedEndpoint: !a.blockedEndpoint })}
                              className={`${btn} ${a.blockedEndpoint ? 'bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100' : 'bg-violet-50 text-violet-700 ring-violet-200 hover:bg-violet-100'}`}
                              title={a.blockedEndpoint ? 'Undo the local endpoint-block override' : 'Block this app for this user on managed devices (recorded locally)'}>
                              {a.blockedEndpoint ? 'Undo block' : 'Block on endpoint'}
                            </button>
                          ) : (
                            <span className="cursor-not-allowed rounded-md px-2 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-slate-100"
                              title="The endpoint agent has not seen this app on a managed device — nothing to block there">Block on endpoint</span>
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
        <GapNote>
          Actions are recorded locally, not sent to the tenant. Revoke maps to a documented route (POST /v1/spm/integrations/records/{'{id}'}/revoke) that could be wired; the per-user browser and endpoint block lists have no captured endpoint yet (the Browser Policy gap). Revoke is only offered where OAuth is a discovery method — without a grant there is no token to revoke.
        </GapNote>
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="MCP services" className="lg:col-span-1"
          sub={allTools ? `All ${mcpTools.length} registered MCP tools.` : 'Registered MCP tools tied to this app by name, endpoint, or provider.'}
          right={mcpTools.length > 0 && (
            <button onClick={() => setAllTools((v) => !v)} className="text-xs font-semibold text-indigo-600 hover:underline">
              {allTools ? 'Show matched' : `Show all ${mcpTools.length}`}
            </button>
          )}>
          {mcpShown.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {feedAnswered(results['mcp-tools']) ? 'No MCP service matches this app.' : 'No MCP tool data.'}
            </div>
          ) : (
            <div className="mt-3 space-y-1">
              {mcpShown.slice(0, 10).map((t) => {
                const calls = callsFor(t)
                const failed = calls.filter(callFailed).length
                return (
                  <button key={t.id || t.name} onClick={() => setTool(t)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-slate-400"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" /></svg>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-700">{t.name}</span>
                      <span className="block truncate text-[11px] text-slate-400">{t.provider || t.apiEndpoint || '—'}</span>
                    </span>
                    {failed > 0 && <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-600">{failed} failed</span>}
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${t.routeThroughACC ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {t.routeThroughACC ? 'routed' : 'direct'}
                    </span>
                  </button>
                )
              })}
              {mcpShown.length > 10 && <div className="px-2 text-xs text-slate-400">+ {mcpShown.length - 10} more — <Link to="/feeds/mcp-tools" className="text-indigo-600 hover:underline">full list</Link></div>}
            </div>
          )}
        </Panel>

        <Panel title={`Findings${findings.length ? ` · ${findings.length}` : ''}`} className="lg:col-span-2"
          sub="Violations mentioning this app across the DLP, security, and responsible-AI feeds, plus its blocked browser events."
          right={
            <div className="flex items-center gap-2">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search findings…"
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none" />
              <Link to="/feeds/dlp-violations" className="shrink-0 text-xs font-semibold text-indigo-600 hover:underline">DLP logs →</Link>
              <Link to="/insights/remediation" className="shrink-0 text-xs font-semibold text-indigo-600 hover:underline">Remediation →</Link>
            </div>
          }>
          {/* `answered` cannot express "failed" as distinct from "never asked",
              so this one reads the raw status on purpose. */}
          {dlp === null && results['dlp-violations']?.status === 'error' && (
            <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              The DLP feed (/v1/Feed/policy-violations) did not load — its endpoint is documented but unconfirmed, so DLP findings are unavailable rather than zero.
            </div>
          )}
          {findings.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              {search ? 'No finding matches the search.' : 'No findings tie to this app in the loaded windows.'}
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {findings.slice(0, 15).map((f, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <span className={`w-24 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-medium ring-1 ${sevChip(f.severity)}`}>{f.severity}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-slate-700">{f.summary}</div>
                    <div className="text-[11px] text-slate-400">{f.kind}{f.when ? ` · ${new Date(f.when).toLocaleString()}` : ''}</div>
                  </div>
                  <Link to={f.href} className="shrink-0 text-[11px] font-medium text-indigo-600 hover:underline">source feed</Link>
                </div>
              ))}
              {findings.length > 15 && <div className="pt-2 text-xs text-slate-400">+ {findings.length - 15} more in the loaded windows.</div>}
            </div>
          )}
          <GapNote>
            Findings here are one page per feed, matched to the app by name or domain because the violation feeds' field names are unconfirmed. The competitor's findings come from red-team test runs; Airia's /v1/RedTeamingCampaign endpoints exist in the spec but are not wired as feeds yet.
          </GapNote>
        </Panel>
      </div>

      {tool && <McpSheet tool={tool} calls={callsFor(tool)} onClose={() => setTool(null)} />}
    </BetaShell>
  )
}
