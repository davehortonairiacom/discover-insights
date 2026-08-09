import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import AppIcon, { normApp as norm, domainsFromEvents, appDomain } from '../../components/AppIcon'
import Radar from '../../components/Radar'
import { Panel, GapNote } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const FEEDS = ['shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'cloud-ai-platform',
  'dlp-violations', 'security-violations', 'responsible-ai-violations', 'mcp-tools', 'mcp-request-log']

// Does a row from a feed with unconfirmed field names concern this app? Scan
// the whole row for the app name (word-bounded, so "Make" doesn't match
// "makes") or its domain. Conservative on purpose: a miss is shown as a miss.
function rowMentions(row, name, domain) {
  const s = JSON.stringify(row) || ''
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (name && new RegExp(`\\b${esc(name)}\\b`, 'i').test(s)) return true
  if (domain && s.toLowerCase().includes(String(domain).toLowerCase())) return true
  return false
}

// Best-effort field readers for documented feeds whose shapes are unconfirmed.
const whenOf = (row) => {
  for (const k of ['timestamp', 'createdAt', 'occurredAt', 'detectedAt', 'startTime']) if (row[k]) return row[k]
  const k = Object.keys(row).find((x) => /(^timestamp$|At$|date)/i.test(x) && !Number.isNaN(+new Date(row[x])))
  return k ? row[k] : null
}
const severityOf = (row) => {
  for (const k of ['severity', 'severityLevel', 'riskLevel', 'risk']) if (row[k] != null && row[k] !== '') return String(row[k])
  return null
}
const summaryOf = (row) => {
  for (const k of ['policyName', 'ruleName', 'violationType', 'title', 'name', 'reason', 'description']) {
    if (typeof row[k] === 'string' && row[k].trim()) return row[k]
  }
  const v = Object.values(row).find((x) => typeof x === 'string' && x.trim().length > 3)
  return v || '—'
}

const sevChip = (sev) => {
  const s = String(sev || '').toLowerCase()
  if (/critical|high/.test(s)) return 'bg-red-50 text-red-700 ring-red-200'
  if (/medium|moderate|warn/.test(s)) return 'bg-amber-50 text-amber-700 ring-amber-200'
  if (/low|info/.test(s)) return 'bg-sky-50 text-sky-700 ring-sky-200'
  return 'bg-slate-50 text-slate-600 ring-slate-200'
}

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

// MCP tool detail sheet, laid out after the competitor's inventory drill-in:
// name + status chip, summary tiles, then a Tool Info key-value list.
function McpSheet({ tool, calls, onClose }) {
  const failed = calls.filter((c) => !/success|ok|^2\d\d$/i.test(String(c.status ?? ''))).length
  const info = [
    ['Name', tool.name],
    ['Type', 'Model Context Protocol'],
    ['Provider', tool.provider],
    ['Endpoint', tool.apiEndpoint],
    ['Project', tool.projectName],
    ['Via gateway', tool.routeThroughACC != null ? (tool.routeThroughACC ? 'Yes' : 'No') : null],
    ['JWT forwarding', tool.useJwtForwarding != null ? (tool.useJwtForwarding ? 'Yes' : 'No') : null],
    ['Created', tool.createdAt ? new Date(tool.createdAt).toLocaleDateString() : null],
    ['ID', tool.id],
  ].filter(([, v]) => v != null && v !== '')
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>

        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 ring-1 ring-slate-200">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-slate-500"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" /><path d="M12 11v9M12 11L4 6.5M12 11l8-4.5" /></svg>
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{tool.name}</h2>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Active</span>
            </div>
            <div className="text-xs text-slate-400">MCP</div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Calls, 7d</div>
            <div className="mt-1 text-sm font-semibold tabular-nums text-slate-800">{nf.format(calls.length)}</div>
            <div className="text-[11px] text-slate-400">{failed ? <span className="text-red-600">{failed} failed</span> : 'none failed'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Category</div>
            <div className="mt-1 text-sm font-semibold text-slate-800">{tool.toolType || 'MCP'}</div>
            <div className="text-[11px] text-slate-400">{tool.provider || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Owner</div>
            <div className="mt-1 truncate text-sm font-semibold text-slate-800">{tool.projectName || '—'}</div>
            <div className="text-[11px] text-slate-400">project</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Access control</div>
            <div className={`mt-1 text-sm font-semibold ${tool.routeThroughACC ? 'text-emerald-600' : 'text-amber-600'}`}>{tool.routeThroughACC ? 'Gateway-routed' : 'Direct'}</div>
            <div className="text-[11px] text-slate-400">{tool.useJwtForwarding ? 'JWT forwarded' : 'no JWT forward'}</div>
          </div>
        </div>

        <h3 className="mt-6 text-sm font-semibold text-slate-800">Tool info</h3>
        <dl className="mt-2 divide-y divide-slate-100 text-sm">
          {info.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-1.5">
              <dt className="shrink-0 text-slate-400">{k}</dt>
              <dd className="truncate text-right font-medium text-slate-700" title={String(v)}>{String(v)}</dd>
            </div>
          ))}
        </dl>
        {tool.description && <p className="mt-3 text-xs text-slate-500">{tool.description}</p>}

        <GapNote>
          The competitor's approve / hold / block workflow has no wired Airia endpoint — access control here reports the tool's actual routing state rather than offering buttons that wouldn't act.
        </GapNote>
      </div>
    </div>
  )
}

// Per-app detailed insights, modeled on the competitor's app report: a general
// score with its formula printed, the OWASP LLM Top-10 radar filled only by
// observable signals, the app's MCP services, and a findings list that folds in
// the DLP log filtered to this app.
export default function AppDetailBeta() {
  const { app: appParam } = useParams()
  const app = decodeURIComponent(appParam || '')
  const hook = useDashboardFeeds(FEEDS)
  const { results } = hook
  const [search, setSearch] = useState('')
  const [tool, setTool] = useState(null)
  const [allTools, setAllTools] = useState(false)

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

  // ---- General score: start at 100, subtract printed deductions. ----
  const blockedShare = appEvents.length ? blockedEvents.length / appEvents.length : 0
  const gradePenalty = !ep?.securityScore ? 0
    : /^a/i.test(ep.securityScore) ? 0 : /^b/i.test(ep.securityScore) ? 5 : /^c/i.test(ep.securityScore) ? 10 : 20
  const deductions = [
    { label: `Blocked traffic share (${Math.round(blockedShare * 100)}% of ${appEvents.length} events)`, points: Math.round(40 * blockedShare) },
    { label: `DLP violations mentioning the app (${dlp ? dlp.length : 'feed unavailable'})`, points: Math.min(25, 5 * (dlp?.length || 0)) },
    { label: `Security violations mentioning the app (${sec ? sec.length : 'feed unavailable'})`, points: Math.min(15, 5 * (sec?.length || 0)) },
    { label: `OAuth grants to corporate data (${oauthGrants.length})`, points: oauthGrants.length ? 10 : 0 },
    { label: `Endpoint security score (${ep?.securityScore || 'not on endpoints'})`, points: gradePenalty },
  ]
  const score = Math.max(0, 100 - deductions.reduce((n, d) => n + d.points, 0))
  const flagged = deductions.filter((d) => d.points > 0).length
  const scoreTone = score >= 80 ? 'text-emerald-600' : score >= 60 ? 'text-amber-600' : 'text-red-600'

  // ---- Radar values: normalise each observable axis against the max count. ----
  const counts = {
    security: sec?.length || 0, dlp: dlp?.length || 0, rai: rai?.length || 0,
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

  // ---- MCP services: tools whose name, endpoint, or provider ties to the app. ----
  const mcpTools = rowsOf(results['mcp-tools'])
  const mcpMatched = mcpTools.filter((t) => rowMentions(t, app, domain))
  const mcpShown = allTools ? mcpTools : mcpMatched
  const mcpCalls = rowsOf(results['mcp-request-log'])
  const callsFor = (t) => mcpCalls.filter((c) => norm(c.assetName) && norm(t.name) && (norm(c.assetName).includes(norm(t.name)) || norm(t.name).includes(norm(c.assetName))))

  // ---- Findings: violations matched to the app + its blocked browser events. ----
  const findings = [
    ...(dlp || []).map((r) => ({ kind: 'DLP', severity: severityOf(r) || 'High', when: whenOf(r), summary: summaryOf(r), href: '/feeds/dlp-violations' })),
    ...(sec || []).map((r) => ({ kind: 'Security', severity: severityOf(r) || 'High', when: whenOf(r), summary: summaryOf(r), href: '/feeds/security-violations' })),
    ...(rai || []).map((r) => ({ kind: 'Responsible AI', severity: severityOf(r) || 'Medium', when: whenOf(r), summary: summaryOf(r), href: '/feeds/responsible-ai-violations' })),
    ...blockedEvents.map((e) => ({ kind: 'Browser', severity: 'Medium', when: e.timestamp, summary: `${e.actionTaken}: ${e.httpMethod || ''} ${e.domain || ''} (${e.userEmail || 'unknown user'})`.trim(), href: '/feeds/browser-events' })),
  ]
    .filter((f) => !search || JSON.stringify(f).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => new Date(b.when || 0) - new Date(a.when || 0))

  return (
    <BetaShell betaId="ai-discovery" hook={hook}
      backTo="/beta/ai-discovery" backLabel="AI App Discovery"
      title={app || 'Application'}
      subtitle={`Detailed insights for ${app} — posture score, OWASP LLM coverage, MCP services, and findings across the violation feeds.`}>

      <div className="mb-4 flex items-center gap-3">
        <AppIcon name={app} domain={domain} className="h-10 w-10" />
        <div className="text-sm text-slate-500">
          {domain && <span className="mr-3">{domain}</span>}
          {appRow && <span className="mr-3">{nf.format(appRow.uniqueUserCount || 0)} users · {nf.format(appRow.eventCount || 0)} events</span>}
          {lastSeen && <span>last seen {daysSince(lastSeen) === 0 ? 'today' : `${daysSince(lastSeen)}d ago`}</span>}
          {!appRow && results['shadow-ai-top-apps'] && <span className="text-amber-600">not in the top-apps window</span>}
        </div>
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
              {results['mcp-tools']?.status === 'ok' ? 'No MCP service matches this app.' : 'No MCP tool data.'}
            </div>
          ) : (
            <div className="mt-3 space-y-1">
              {mcpShown.slice(0, 10).map((t) => {
                const calls = callsFor(t)
                const failed = calls.filter((c) => !/success|ok|^2\d\d$/i.test(String(c.status ?? ''))).length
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
            </div>
          }>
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
