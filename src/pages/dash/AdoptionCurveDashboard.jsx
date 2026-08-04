import Kpi from '../../components/Kpi'
import TrendChart from '../../components/TrendChart'
import DashShell, { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, isSample, daysSince } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const FEEDS = ['endpoint-actions', 'endpoint']

// 14 · Enforcement Adoption Curve — remediation actually landing: every config
// rewrite the endpoint agent applied, cumulative, with fleet enforcement beside.
//
// Join note: reconcile actions carry deviceId values like "Ai-LXFGK7Q0XP",
// which match the endpoint feed's hostName, not its deviceId ("d-…"). The two
// feeds use different identifier schemes for the same machine.
export default function AdoptionCurveDashboard() {
  const hook = useDashboardFeeds(FEEDS)
  const { results } = hook

  const actions = rowsOf(results['endpoint-actions'])
    .filter((a) => a.occurredAt)
    .sort((a, b) => new Date(a.occurredAt) - new Date(b.occurredAt))
  const applied = actions.filter((a) => a.applied)
  const failed = actions.filter((a) => a.applied === false)
  const successPct = actions.length ? Math.round((applied.length / actions.length) * 100) : null

  // Cumulative burn-up, bucketed daily.
  const points = []
  let cum = 0
  const byDay = new Map()
  for (const a of applied) byDay.set(a.occurredAt.slice(0, 10), (byDay.get(a.occurredAt.slice(0, 10)) || 0) + 1)
  for (const [day, n] of [...byDay.entries()].sort()) { cum += n; points.push({ date: new Date(day), value: cum }) }

  const devices = rowsOf(results['endpoint'])
  const enforced = devices.filter((d) => /enforce/i.test(String(d.policyMode || ''))).length
  const routedApps = devices.reduce((n, d) => n + (d.routedAppCount || 0), 0)

  // Per-client adoption: distinct devices with an applied rewrite for each
  // client (claude-code, cursor, …), against the reporting fleet.
  const perClient = new Map()
  for (const a of applied) {
    if (!perClient.has(a.clientId)) perClient.set(a.clientId, new Set())
    perClient.get(a.clientId).add(a.deviceId)
  }
  const clients = [...perClient.entries()].map(([client, devs]) => ({ client, devices: devs.size }))
    .sort((a, b) => b.devices - a.devices)

  // Quiet devices: reporting in, but no applied rewrite in the visible window.
  const touchedHosts = new Set(applied.map((a) => a.deviceId))
  const quiet = devices.filter((d) => !touchedHosts.has(d.hostName))

  const sampled = isSample(results['endpoint-actions'])

  return (
    <DashShell insightId="adoption-curve" hook={hook}
      title="Enforcement adoption curve"
      subtitle="Config rewrites the agent applied, cumulative over time — the burn-up, with fleet enforcement beside it.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Rewrites applied" value={results['endpoint-actions'] ? `${nf.format(applied.length)}${sampled ? ` of ${nf.format(popOf(results['endpoint-actions']))}` : ''}` : '—'}
          sub={sampled ? 'latest page — server holds more' : 'all recorded actions'} tone="ok" />
        <Kpi label="Success rate" value={successPct != null ? `${successPct}%` : '—'}
          sub={failed.length ? `${failed.length} failed or reverted` : 'no failures in view'}
          tone={successPct === 100 ? 'ok' : successPct >= 90 ? 'warn' : 'bad'} />
        <Kpi label="Fleet enforcement" value={devices.length ? `${enforced}/${devices.length}` : '—'}
          sub="devices under an enforce policy" tone={devices.length && enforced === devices.length ? 'ok' : 'warn'} />
        <Kpi label="Apps routed" value={results['endpoint'] ? nf.format(routedApps) : '—'}
          sub="app configs pointing at the gateway" />
        <Kpi label="Quiet devices" value={devices.length ? nf.format(quiet.length) : '—'}
          sub="reporting, but no rewrite in view" tone={quiet.length ? 'warn' : 'ok'} />
      </div>

      <Panel title="Cumulative applied rewrites" sub="Each point is a day; the line only goes up. Flat stretches are the thing to ask about." className="mb-4">
        <div className="mt-3">
          <TrendChart points={points} color="#4f46e5" label="Cumulative applied config rewrites" />
        </div>
        {sampled && (
          <GapNote>
            The server reports {nf.format(popOf(results['endpoint-actions']))} actions and this page holds the latest {actions.length} — the curve covers the visible window, not the full history.
          </GapNote>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Adoption by client" sub="Distinct devices with an applied rewrite, per AI client — 'Claude Code routed on N of M devices'.">
          {clients.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No applied actions.</div> : (
            <div className="mt-3 space-y-2.5">
              {clients.map((c) => (
                <div key={c.client}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-xs text-slate-700">{c.client}</span>
                    <span className="text-xs tabular-nums text-slate-500">{c.devices} of {devices.length || '?'} devices</span>
                  </div>
                  <Bar value={c.devices} max={devices.length || c.devices} className="bg-emerald-500" />
                </div>
              ))}
            </div>
          )}
          <div className="mt-2 text-[11px] text-slate-400">
            Joined on action.deviceId ↔ endpoint.hostName — the two feeds use different id schemes for the same machine.
          </div>
        </Panel>

        <Panel title="Devices going quiet" sub="Enrolled and reporting, but no enforcement activity in the visible window.">
          {quiet.length === 0 ? <div className="py-8 text-center text-sm text-emerald-600">Every reporting device shows recent enforcement activity.</div> : (
            <div className="mt-3 space-y-2">
              {quiet.map((d) => (
                <div key={d.deviceId} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <span className="truncate text-sm text-slate-700">{d.hostName} <span className="text-xs text-slate-400">· {d.userName || '—'}</span></span>
                  <span className="flex shrink-0 items-center gap-1.5 text-[10px]">
                    {!/enforce/i.test(String(d.policyMode || '')) && <span className="rounded bg-red-50 px-1 py-0.5 font-medium text-red-600">no enforce policy</span>}
                    {daysSince(d.lastSeen) > 7 && <span className="rounded bg-amber-50 px-1 py-0.5 font-medium text-amber-700">unseen {daysSince(d.lastSeen)}d</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </DashShell>
  )
}
