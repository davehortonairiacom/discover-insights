import Kpi from '../../components/Kpi'
import Donut from '../../components/Donut'
import DashShell, { Panel, GapNote } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const FEEDS = ['endpoint', 'endpoint-apps']

// Composite risk per the deck: secrets, MCP count, policy and MDM state, with
// recency bands on lastSeen. The weights are a judgement, so they are printed
// on the page rather than buried here — a ranking no one can interrogate is
// just an opinion with decimals.
const WEIGHTS = { secret: 3, mcp: 1, noPolicy: 8, noMdm: 4, stale: 4 }

function score(d) {
  const reasons = []
  let s = 0
  const keys = d.plaintextSecretCount || 0
  const mcp = d.mcpCount || 0
  const enforced = /enforce/i.test(String(d.policyMode || ''))
  const staleDays = daysSince(d.lastSeen)
  if (keys) { s += keys * WEIGHTS.secret; reasons.push(`${keys} plaintext key${keys > 1 ? 's' : ''}`) }
  if (mcp) { s += mcp * WEIGHTS.mcp; reasons.push(`${mcp} MCP server${mcp > 1 ? 's' : ''}`) }
  if (!enforced) { s += WEIGHTS.noPolicy; reasons.push('no enforce policy') }
  if (!d.mdmManaged) { s += WEIGHTS.noMdm; reasons.push('no MDM') }
  if (staleDays != null && staleDays > 7) { s += WEIGHTS.stale; reasons.push(`unseen ${staleDays}d`) }
  return { score: s, reasons, enforced, staleDays }
}

const band = (days) => (days == null ? '—' : days <= 7 ? 'seen this week' : days <= 30 ? '7–30 days' : 'over 30 days')

export default function DeviceWatchlistDashboard() {
  const hook = useDashboardFeeds(FEEDS)
  const { results } = hook

  const devices = rowsOf(results['endpoint']).map((d) => ({ ...d, ...score(d) }))
  const ranked = [...devices].sort((a, b) => b.score - a.score)
  const maxScore = ranked[0]?.score || 1

  const unpoliced = devices.filter((d) => !d.enforced)
  const stale = devices.filter((d) => d.staleDays != null && d.staleDays > 7)
  const worstCombo = devices.filter((d) => !d.enforced && (d.plaintextSecretCount || 0) > 0)
  const mdmCovered = devices.filter((d) => d.mdmManaged).length

  const apps = rowsOf(results['endpoint-apps'])
  const secured = apps.filter((a) => /secured/i.test(String(a.securedStatus || ''))).length
  const securable = apps.filter((a) => a.isSecurable).length

  return (
    <DashShell insightId="ungoverned-devices" hook={hook}
      title="Ungoverned device watchlist"
      subtitle="Workstations holding AI tooling and secrets where no control applies — the enrolment queue, ranked.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="No enforce policy" value={results['endpoint'] ? nf.format(unpoliced.length) : '—'}
          sub={`of ${devices.length} devices reporting`} tone={unpoliced.length ? 'bad' : 'ok'} />
        <Kpi label="Keys where no control applies" value={results['endpoint'] ? nf.format(worstCombo.reduce((n, d) => n + (d.plaintextSecretCount || 0), 0)) : '—'}
          sub={`across ${worstCombo.length} unpoliced device${worstCombo.length === 1 ? '' : 's'}`}
          tone={worstCombo.length ? 'bad' : 'ok'} hint="The deck's headline case: secrets on a device the policy never reaches" />
        <Kpi label="Gone quiet" value={results['endpoint'] ? nf.format(stale.length) : '—'}
          sub="unseen for over 7 days" tone={stale.length ? 'warn' : 'ok'}
          hint="A risky device that stops reporting is the worst kind of unknown" />
        <Kpi label="MDM coverage" value={results['endpoint'] && devices.length ? `${Math.round((mdmCovered / devices.length) * 100)}%` : '—'}
          sub={`${mdmCovered} of ${devices.length} managed`} tone={mdmCovered === devices.length ? 'ok' : 'warn'} />
        <Kpi label="Endpoint apps secured" value={results['endpoint-apps'] ? `${secured}/${apps.length}` : '—'}
          sub={`${securable} securable`} hint="securedStatus from /v1/security/local-apps" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Watchlist" sub="Ranked by composite risk. Every chip is a field, not a judgement." className="lg:col-span-2">
          {ranked.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No devices reporting.</div> : (
            <div className="mt-3 space-y-3">
              {ranked.map((d, i) => (
                <div key={d.deviceId} className={`rounded-lg border px-3 py-2 ${i === 0 && d.score > 0 ? 'border-red-200 bg-red-50/40' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <span className="text-xs tabular-nums text-slate-400">#{i + 1}</span>
                      {d.hostName}
                      <span className="text-xs font-normal text-slate-400">{d.userName || '—'}</span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-slate-800">{d.score}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${d.score / maxScore > 0.66 ? 'bg-red-400' : d.score / maxScore > 0.33 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                      style={{ width: `${(d.score / maxScore) * 100}%` }} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {d.reasons.length === 0
                      ? <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">nothing flagged</span>
                      : d.reasons.map((r) => (
                        <span key={r} className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${/no enforce|key/.test(r) ? 'bg-red-50 text-red-600' : /unseen|MDM/.test(r) ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{r}</span>
                      ))}
                    <span className="ml-auto rounded bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-400">{band(d.staleDays)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            <span className="font-medium text-slate-600">Score = </span>
            keys×{WEIGHTS.secret} + MCP servers×{WEIGHTS.mcp} + no-enforce-policy {WEIGHTS.noPolicy} + no-MDM {WEIGHTS.noMdm} + unseen&gt;7d {WEIGHTS.stale}.
            The weights are a starting point — argue with them, that is what they are printed for.
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Policy mix">
            {devices.length === 0 ? <div className="py-6 text-center text-sm text-slate-400">No data.</div> : (
              <div className="mt-2 flex justify-center">
                <Donut size={150} thickness={20}
                  slices={[
                    { key: 'enforced', label: 'Enforce', value: devices.length - unpoliced.length, color: '#10b981' },
                    { key: 'other', label: 'Monitor / none', value: unpoliced.length, color: '#f59e0b' },
                  ]}
                  centerValue={devices.length ? `${Math.round(((devices.length - unpoliced.length) / devices.length) * 100)}%` : '—'}
                  centerLabel="enforced" />
              </div>
            )}
            <div className="mt-2 text-center text-[11px] text-slate-400">policyMode per device — blank counts as ungoverned.</div>
          </Panel>

          <Panel title="Recency bands" sub="When each device last reported in.">
            <div className="mt-2 space-y-1.5 text-sm">
              {[['seen this week', (d) => d.staleDays != null && d.staleDays <= 7, 'text-emerald-600'],
                ['7–30 days', (d) => d.staleDays > 7 && d.staleDays <= 30, 'text-amber-600'],
                ['over 30 days', (d) => d.staleDays > 30, 'text-red-600']].map(([label, fn, cls]) => (
                <div key={label} className="flex justify-between">
                  <span className="text-slate-600">{label}</span>
                  <span className={`font-semibold tabular-nums ${cls}`}>{devices.filter(fn).length}</span>
                </div>
              ))}
            </div>
            <GapNote>
              The fleet beyond these {devices.length} devices is invisible — a machine with no agent appears nowhere. The estate denominator on the coverage dashboard bounds how much this list can claim.
            </GapNote>
          </Panel>
        </div>
      </div>
    </DashShell>
  )
}
