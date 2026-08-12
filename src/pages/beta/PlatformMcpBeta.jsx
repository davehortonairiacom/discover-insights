import { useState } from 'react'
import { Link } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import Kpi from '../../components/Kpi'
import McpSheet, { callsForTool, callFailed } from '../../components/McpSheet'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, daysSince, answered as feedAnswered } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const FEEDS = ['mcp-tools', 'mcp-request-log', 'gateway-monitoring', 'cost-tools', 'constraint-rules', 'agent-constraint-enforcement']

const ago = (iso) => {
  const d = daysSince(iso)
  if (d == null) return '—'
  return d === 0 ? 'today' : `${d}d ago`
}

// The builders' view: the MCP surface (registered tools, whether their calls
// pass through the gateway), call health, gateway traffic by model, and the
// guardrails constraining agent tool use.
export default function PlatformMcpBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const [tool, setTool] = useState(null)

  const tools = rowsOf(results['mcp-tools'])
  const calls = rowsOf(results['mcp-request-log'])
  const callsTotal = popOf(results['mcp-request-log'])
  const failedCalls = calls.filter(callFailed)
  const unrouted = tools.filter((t) => t.routeThroughACC === false)
  const routedShare = tools.length ? Math.round(((tools.length - unrouted.length) / tools.length) * 100) : null

  const toolRows = tools.map((t) => {
    const tc = callsForTool(calls, t)
    const failed = tc.filter(callFailed).length
    const last = tc.map((c) => c.startTime).sort().at(-1)
    return { t, calls: tc, count: tc.length, failed, last }
  }).sort((a, b) => b.count - a.count)
  const maxToolCalls = toolRows[0]?.count || 1

  // Gateway traffic grouped by model.
  const gateway = rowsOf(results['gateway-monitoring'])
  const byModel = new Map()
  for (const r of gateway) {
    const k = r.requestModel || 'unknown'
    const m = byModel.get(k) || { model: k, provider: r.providerType, requests: 0, tokens: 0, errors: 0 }
    m.requests += 1
    m.tokens += r.totalTokens || 0
    if (!/^2\d\d$/.test(String(r.statusCode ?? ''))) m.errors += 1
    byModel.set(k, m)
  }
  const models = [...byModel.values()].sort((a, b) => b.requests - a.requests)
  const maxModelReq = models[0]?.requests || 1

  // Guardrails: the rule set and its recent decisions.
  const rules = rowsOf(results['constraint-rules'])
  const enforcement = rowsOf(results['agent-constraint-enforcement'])
  const enforcementBlocked = enforcement.filter((e) => /block/i.test(String(e.action || '')))

  // Execution volume per tool from the 30-day rollup (includes non-MCP tools).
  const toolCost = [...rowsOf(results['cost-tools'])].sort((a, b) => (b.totalExecutions || 0) - (a.totalExecutions || 0))
  const maxToolExec = toolCost[0]?.totalExecutions || 1

  return (
    <BetaShell betaId="platform-mcp" provenanceId="platform-mcp" hook={hook}
      title="Platform · MCP & Gateway"
      subtitle="The tool surface behind the agents — MCP services and their routing, call health, gateway traffic, and the guardrails on tool use.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="MCP tools registered" value={feedAnswered(results['mcp-tools']) ? nf.format(tools.length) : '—'} sub="from the tool registry (/v1/Tools)" />
        <Kpi label="Gateway-routed" value={routedShare != null ? `${routedShare}%` : '—'}
          tone={routedShare != null ? (routedShare === 100 ? 'ok' : 'warn') : undefined}
          sub={unrouted.length ? `${unrouted.length} tool${unrouted.length === 1 ? '' : 's'} connect directly` : 'every tool passes access control'} />
        <Kpi label="MCP calls" value={feedAnswered(results['mcp-request-log']) ? nf.format(calls.length) : '—'}
          sub={callsTotal != null && callsTotal > calls.length ? `window · server reports ${nf.format(callsTotal)} in 7d` : '7-day window'} />
        <Kpi label="Failed calls" value={feedAnswered(results['mcp-request-log']) ? nf.format(failedCalls.length) : '—'}
          tone={failedCalls.length ? 'bad' : 'ok'}
          sub={calls.length ? `${Math.round((failedCalls.length / calls.length) * 100)}% of the window` : 'no calls loaded'} />
        <Kpi label="Constraint rules" value={feedAnswered(results['constraint-rules']) ? nf.format(rules.length) : '—'}
          sub={enforcement.length ? `${nf.format(enforcementBlocked.length)} blocked of ${nf.format(enforcement.length)} recent decisions` : 'no recent decisions loaded'} />
      </div>

      <Panel title={`MCP service inventory${tools.length ? ` · ${tools.length}` : ''}`} className="mb-4"
        sub="Every registered MCP tool, its owner, and whether its calls pass through the gateway. Click a row for the full sheet.">
        {tools.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">No MCP tools in the registry.</div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Tool</th>
                  <th className="px-3 py-2 font-semibold">Owner</th>
                  <th className="px-3 py-2 font-semibold">Access control</th>
                  <th className="px-3 py-2 font-semibold">Calls, window</th>
                  <th className="px-3 py-2 font-semibold">Failed</th>
                  <th className="px-3 py-2 font-semibold">Last Call</th>
                </tr>
              </thead>
              <tbody>
                {toolRows.map(({ t, count, failed, last }) => (
                  <tr key={t.id || t.name} onClick={() => setTool(t)}
                    className="cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2.5">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-slate-400"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" /></svg>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800">{t.name}</div>
                          <div className="truncate text-[11px] text-slate-400">{t.apiEndpoint || t.provider || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{t.projectName || '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${t.routeThroughACC ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>
                        {t.routeThroughACC ? 'Gateway-routed' : 'Direct'}
                      </span>
                      {t.useJwtForwarding && <span className="ml-1 inline-flex rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-sky-200">JWT</span>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-8 shrink-0 tabular-nums text-slate-700">{nf.format(count)}</span>
                        <div className="w-20"><Bar value={count} max={maxToolCalls} className="bg-sky-500" /></div>
                      </div>
                    </td>
                    <td className="px-3 py-2">{failed ? <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-red-200">{failed}</span> : <span className="text-slate-300">0</span>}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{last ? ago(last) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <GapNote>
          "Direct" tools bypass the gateway, so their calls are neither logged nor access-controlled — each one is auto-queued in <Link to="/insights/remediation" className="font-semibold underline underline-offset-2">Remediation</Link>. Re-routing has no wired endpoint; it's a change in the tool's registration.
        </GapNote>
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Gateway traffic by model" sub="The latest gateway page grouped by requested model.">
          {models.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No gateway traffic loaded.</div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {models.slice(0, 8).map((m) => (
                <div key={m.model}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{m.model}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {nf.format(m.requests)} req · {nf.format(m.tokens)} tok
                      {m.errors > 0 && <span className="ml-1 text-red-500">· {m.errors} err</span>}
                    </span>
                  </div>
                  <Bar value={m.requests} max={maxModelReq} className="bg-violet-500" />
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Tool executions, 30d" sub="From the Cost by Tool rollup — MCP servers and built-ins together.">
          {toolCost.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No tool rollup loaded.</div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {toolCost.slice(0, 8).map((t) => (
                <div key={t.toolName}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{t.toolName}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {nf.format(t.totalExecutions || 0)}
                      {(t.successRate ?? null) != null && (
                        <span className={`ml-1 ${t.successRate < 90 ? 'text-red-500' : 'text-slate-400'}`}>· {Math.round(t.successRate)}% ok</span>
                      )}
                    </span>
                  </div>
                  <Bar value={t.totalExecutions || 0} max={maxToolExec} className={t.successRate != null && t.successRate < 90 ? 'bg-red-400' : 'bg-emerald-500'} />
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Guardrails on tool use" sub="Active constraint rules, and what enforcement recently decided.">
          {rules.length === 0 && enforcement.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No constraint data loaded.</div>
          ) : (
            <>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {rules.slice(0, 6).map((r) => (
                  <span key={r.id || r.name} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600">{r.name}</span>
                ))}
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {enforcement.slice(0, 5).map((e, i) => (
                  <div key={i} className="flex items-center gap-2.5 py-1.5 text-xs">
                    <span className={`w-16 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-medium ring-1 ${/block/i.test(String(e.action || '')) ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-slate-50 text-slate-600 ring-slate-200'}`}>{e.action || '—'}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{e.toolName || '—'} <span className="text-slate-400">by {e.agentName || '—'}</span></span>
                    <span className="shrink-0 text-slate-400">{e.timestamp ? ago(e.timestamp) : ''}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <GapNote>
            The enforcement feed is documented but unconfirmed live — its `details` field arrives as a JSON string. Rules and decisions shown are the loaded pages.
          </GapNote>
        </Panel>
      </div>

      {tool && <McpSheet tool={tool} calls={callsForTool(calls, tool)} onClose={() => setTool(null)} />}
    </BetaShell>
  )
}
