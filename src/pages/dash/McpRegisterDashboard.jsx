import { Link } from 'react-router-dom'
import Kpi from '../../components/Kpi'
import Donut from '../../components/Donut'
import DashShell, { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, daysSince } from '../../lib/useDashboardFeeds'
import { loadCodeScanStats } from '../../lib/codescan'
import { airiaFetch, pick } from '../../lib/airia'

const nf = new Intl.NumberFormat()
const FEEDS = ['endpoint', 'mcp-tools', 'mcp-gateways', 'mcp-request-log', 'code-scanner']

// 03 · Shadow MCP Server Register. The register spans three sightings of the
// same thing: MCP servers configured on devices (endpoint agent), MCP servers
// registered as tools (the sanctioned set), and McpServer findings in code.
export default function McpRegisterDashboard() {
  const hook = useDashboardFeeds(FEEDS, {
    // Code sightings come from the per-repo statistics chain.
    extra: async (signal) => {
      const repos = pick(await airiaFetch('/v1/CodeScanner/repositories', { query: { pageNumber: 1, pageSize: 50 }, signal }), 'items')
      return loadCodeScanStats(repos, { signal })
    },
  })
  const { results, extras } = hook

  const devices = rowsOf(results['endpoint'])
  const onDevices = devices.reduce((n, d) => n + (d.mcpCount || 0), 0)
  const routedOnDevices = devices.reduce((n, d) => n + (d.mcpRoutedServerCount || 0), 0)
  const hoarders = [...devices].sort((a, b) => (b.mcpCount || 0) - (a.mcpCount || 0)).filter((d) => d.mcpCount > 0)
  const maxMcp = hoarders[0]?.mcpCount || 1

  const tools = rowsOf(results['mcp-tools'])
  const toolsRouted = tools.filter((t) => t.routeThroughACC).length
  const gateways = rowsOf(results['mcp-gateways'])
  const calls7d = popOf(results['mcp-request-log'])

  const inCode = extras?.totals?.McpServer ?? null
  const codeFailed = extras?.failed?.length || 0

  return (
    <DashShell insightId="mcp-register" hook={hook}
      title="Shadow MCP server register"
      subtitle="MCP servers seen on devices, registered as tools, and declared in code — and whether they route through the gateway.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="On devices" value={results['endpoint'] ? nf.format(onDevices) : '—'}
          sub={`server configs across ${devices.length} devices`} tone="warn"
          hint="Sum of mcpCount from /v1/security/endpoints — sightings, not deduplicated servers" />
        <Kpi label="Routed via gateway" value={results['endpoint'] ? nf.format(routedOnDevices) : '—'}
          sub={onDevices ? `${Math.round((routedOnDevices / onDevices) * 100)}% of device configs` : 'no devices'}
          tone={onDevices && routedOnDevices / onDevices >= 0.5 ? 'ok' : 'warn'}
          hint="mcpRoutedServerCount per device — configs the agent rewired through the MCP gateway" />
        <Kpi label="Registered as tools" value={results['mcp-tools'] ? nf.format(popOf(results['mcp-tools'])) : '—'}
          sub={`${toolsRouted} route through the gateway`} />
        <Kpi label="In code" value={inCode != null ? nf.format(inCode) : '—'}
          sub={inCode != null ? 'McpServer findings, latest scans' : 'statistics chain unavailable'} tone="warn" />
        <Kpi label="Gateway calls, 7d" value={calls7d != null ? nf.format(calls7d) : '—'}
          sub={`${gateways.length} MCP gateways configured`} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Routed vs direct on devices" sub="Configs the endpoint agent rewired through the gateway against those still talking direct." className="lg:col-span-1">
          {onDevices ? (
            <div className="mt-3 flex justify-center">
              <Donut size={180}
                slices={[
                  { key: 'routed', label: 'Routed via gateway', value: routedOnDevices, color: '#4f46e5' },
                  { key: 'direct', label: 'Direct', value: onDevices - routedOnDevices, color: '#7c3aed' },
                ]}
                centerValue={`${Math.round(((onDevices - routedOnDevices) / onDevices) * 100)}%`}
                centerLabel="Direct" />
            </div>
          ) : <div className="py-8 text-center text-sm text-slate-400">No device data.</div>}
          <div className="mt-2 text-center text-[11px] text-slate-400">
            From mcpCount / mcpRoutedServerCount per device — counts of configs, so one server on two devices counts twice.
          </div>
        </Panel>

        <Panel title="Devices hoarding MCP servers" sub="Ranked by configured server count, with the routed share of each." className="lg:col-span-2">
          {hoarders.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No MCP servers on any device.</div> : (
            <div className="mt-3 space-y-2.5">
              {hoarders.slice(0, 8).map((d) => (
                <div key={d.deviceId}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{d.hostName} <span className="text-xs text-slate-400">· {d.userName || '—'}</span></span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {d.mcpCount} servers · {d.mcpRoutedServerCount || 0} routed
                      {!String(d.policyMode || '').match(/enforce/i) && <span className="ml-1 rounded bg-red-50 px-1 py-0.5 text-[10px] font-medium text-red-600">no enforce policy</span>}
                    </span>
                  </div>
                  <div className="mt-1 flex gap-0.5">
                    <div className="h-1.5 rounded-l-full bg-indigo-500" style={{ width: `${((d.mcpRoutedServerCount || 0) / maxMcp) * 100}%` }} />
                    <div className="h-1.5 rounded-r-full bg-violet-400" style={{ width: `${(((d.mcpCount || 0) - (d.mcpRoutedServerCount || 0)) / maxMcp) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Registered MCP tools" sub="The sanctioned set — /v1/Tools filtered to MCP." className="lg:col-span-1">
          <div className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-slate-600">Route through gateway</span><span className="font-semibold tabular-nums text-emerald-600">{toolsRouted}</span></div>
            <div className="flex justify-between"><span className="text-slate-600">Talk direct</span><span className="font-semibold tabular-nums text-amber-600">{tools.length - toolsRouted}</span></div>
            <div className="flex justify-between border-t border-slate-100 pt-1.5"><span className="text-slate-600">JWT forwarding on</span><span className="tabular-nums text-slate-700">{tools.filter((t) => t.useJwtForwarding).length}</span></div>
          </div>
          <GapNote>
            Device configs expose counts, not server names, so the register cannot yet say which device-side servers match the registered set — that needs the device drill (/v1/security/endpoints/{'{deviceId}'}).
          </GapNote>
        </Panel>

        <Panel title="MCP gateways" sub="What each gateway exposes." className="lg:col-span-1">
          {gateways.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No gateway data.</div> : (
            <div className="mt-3 space-y-2">
              {gateways.slice(0, 6).map((g) => (
                <div key={g.id} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-0">
                  <span className="truncate text-sm text-slate-700">{g.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500">
                    {g.allowedToolsAll ? 'all tools' : `${(g.allowedTools || []).length} tools`} · {g.level?.toLowerCase()}
                  </span>
                </div>
              ))}
              {gateways.length > 6 && <div className="text-xs text-slate-400">+ {gateways.length - 6} more — <Link to="/feeds/mcp-gateways" className="text-indigo-600 hover:underline">full list</Link></div>}
            </div>
          )}
        </Panel>

        <Panel title="In code" sub="McpServer findings from each repo's latest scan." className="lg:col-span-1">
          {!extras || extras.repos.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {codeFailed ? `Statistics unavailable for ${codeFailed} repo${codeFailed > 1 ? 's' : ''}.` : 'No scan statistics yet.'}
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {extras.repos
                .map((r) => ({ ...r, n: r.stats.McpServer || 0 }))
                .sort((a, b) => b.n - a.n)
                .slice(0, 6)
                .map((r) => (
                  <div key={r.repo}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm text-slate-700">{r.repo}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {r.n}{daysSince(r.lastScanAt) > 30 && <span className="ml-1 rounded bg-amber-50 px-1 py-0.5 text-[10px] text-amber-700">scan {daysSince(r.lastScanAt)}d old</span>}
                      </span>
                    </div>
                    <Bar value={r.n} max={Math.max(...extras.repos.map((x) => x.stats.McpServer || 0), 1)} className="bg-sky-500" />
                  </div>
                ))}
            </div>
          )}
        </Panel>
      </div>
    </DashShell>
  )
}
