import { Link } from 'react-router-dom'
import ShadowShell, { GapTile } from '../../components/ShadowShell'
import Donut from '../../components/Donut'
import TrendChart from '../../components/TrendChart'
import { Panel } from '../../components/DashShell'
import { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { useDashboardFeeds, rowsOf } from '../../lib/useDashboardFeeds'
import {
  readDenominators, coverageSurfaces, overallCoverage, governanceSplit, splitTotals,
} from '../../lib/dashboards'
import {
  DASH_FEEDS, exposure, postureScore, remediationProgress, postureMetrics, AREAS, RISKS,
} from '../../lib/dashboard'
import {
  usePostureHistory, scorePoints, deltaOf, recordSnapshot, clearSnapshots,
} from '../../lib/snapshots'
import { DEMO_DENOMINATORS } from '../../lib/demoData'
import { useSanctions } from '../../lib/sanctions'
import { useRemediation } from '../../lib/remediation'
import { KpiBand, PostureCard } from './panels'

const nf = new Intl.NumberFormat()
const when = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

// Movement is shown against locally stored readings, because no Airia feed
// keeps yesterday's numbers. Until a second reading exists there is nothing to
// compare, and the screen says so rather than drawing a flat line.
export default function Trends() {
  const hook = useDashboardFeeds(DASH_FEEDS, { allowDemo: true })
  const { results, demo } = hook
  const sanctions = useSanctions()
  const remediation = useRemediation()

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const apps = [...new Set([
    ...rowsOf(results['shadow-ai-top-apps']).map((a) => a.sourceApplication),
    ...events.map((e) => e.sourceApplication),
  ])].filter(Boolean).map((name) => ({ name, domain: appDomain(name, eventDomains) }))
  const ctx = { sanctions, remediation, apps }

  const surfaces = coverageSurfaces(results, demo ? DEMO_DENOMINATORS : readDenominators())
  const coverage = overallCoverage(surfaces)
  const split = governanceSplit(results, 'activity')
  const totals = splitTotals(split)
  const exp = exposure(results)
  const posture = postureScore(results, { ungovernedPct: totals?.ungovernedPct ?? null, exposureStats: exp })
  const progress = remediationProgress(results, ctx)

  const mode = demo ? 'demo' : 'live'
  const metrics = postureMetrics(results, { coverage, totals, exp, posture, progress })
  const history = usePostureHistory(mode,
 metrics, hook.complete)
  const { snaps, latest, baseline, dayOverDay, sinceLabel } = history

  const points = scorePoints(snaps)
  const hasSeries = points.length >= 2
  const hasBaseline = Boolean(latest && baseline)

  // Areas and risks, ranked by how far they actually moved.
  const areaMoves = AREAS
    .map((a) => ({ ...a, d: deltaOf(latest, baseline, a.key, a.better) }))
    .filter((a) => a.d)
  const maxAreaMove = Math.max(...areaMoves.map((a) => Math.abs(a.d.change)), 1)

  const riskMoves = RISKS
    .map((r) => ({ ...r, d: deltaOf(latest, baseline, r.key, 'down') }))
    .filter((r) => r.d)
    .sort((a, b) => Math.abs(b.d.change) - Math.abs(a.d.change))

  const moveCls = (improved) => (improved == null ? 'text-slate-400' : improved ? 'text-emerald-600' : 'text-red-600')
  const arrow = (change) => (change === 0 ? '' : change > 0 ? '↑' : '↓')

  return (
    <ShadowShell hook={hook}
      title="Shadow AI Progress & Trends"
      subtitle="How the posture is changing, measured against readings kept locally — no Airia feed stores a previous period.">

      <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${hasBaseline ? 'border-slate-200 bg-white text-slate-600' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {hasBaseline ? (
              <>
                <span className="font-semibold text-slate-800">
                  {nf.format(snaps.length)} reading{snaps.length === 1 ? '' : 's'} stored{mode === 'demo' ? ' (demo namespace)' : ''}.
                </span>{' '}
                Comparing {when(latest.at)} against {when(baseline.at)}
                {!dayOverDay && <span className="text-amber-700"> — same day, so this is movement since the previous reading, not day over day</span>}.
              </>
            ) : (
              <>
                <span className="font-semibold">
                  {snaps.length === 1 ? 'First reading recorded — nothing to compare against yet.' : 'No readings stored yet.'}
                </span>{' '}
                Movement needs two. One is taken automatically per day from whichever screen you open; use
                <em> Record a reading</em> to take another now.
                {mode === 'demo' && ' Demo readings are kept separately so they can never become real history.'}
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => recordSnapshot(mode, metrics, { force: true })}
              disabled={metrics.score == null}
              className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
              title={metrics.score == null ? 'Nothing to record — no feed has answered' : 'Store the current numbers as a reading'}>
              Record a reading
            </button>
            {snaps.length > 0 && (
              <button onClick={() => clearSnapshots(mode)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                Clear history
              </button>
            )}
          </div>
        </div>
      </div>

      <KpiBand coverage={coverage} totals={totals} unit="activity" exp={exp} showBaselineGap history={history} />

      <div className="mb-4 grid gap-3 lg:grid-cols-3">
        <PostureCard posture={posture} />

        {hasSeries ? (
          <Panel title="Posture score over time" sub={`${nf.format(points.length)} readings · ${mode === 'demo' ? 'demo namespace' : 'live'}`}>
            <div className="mt-2">
              <TrendChart points={points} color="#4f46e5" label="Posture score over time" height={150} />
            </div>
            <p className="mt-1 text-[10px] text-slate-400">
              Each point is a stored reading, not an interpolation. Gaps in time are not filled.
            </p>
          </Panel>
        ) : (
          <GapTile title="Posture score over time"
            why={snaps.length === 1
              ? 'One reading stored. A second one turns this into a real line — take it now, or wait for tomorrow\'s automatic reading.'
              : 'The score is computed fresh on every load. Nothing is plotted until at least two readings have been stored.'}>
            <div className="mt-3 flex h-24 items-end gap-1.5 opacity-40">
              {[38, 41, 39, 44, 47, 45, 52, 55, 53, 58, 62, 60, 66, 71, 76].map((h, i) => (
                <div key={i} className="min-w-0 flex-1 rounded-t bg-amber-300" style={{ height: `${h}%` }} />
              ))}
            </div>
            <div className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wide text-amber-700">Shape illustrative — no data behind it</div>
          </GapTile>
        )}

        <Panel title="Remediation progress" sub="From the locally tracked statuses on the Remediation Center."
          right={<Link to="/insights/remediation" className="text-xs font-semibold text-indigo-600 hover:underline">Open →</Link>}>
          {!progress ? (
            <div className="py-8 text-center text-sm text-slate-400">Nothing derivable from the loaded feeds.</div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-4">
              <Donut size={148} thickness={20}
                centerValue={`${progress.pct}%`} centerLabel="closed"
                slices={[
                  { key: 'done', label: 'Completed', value: progress.completed, color: '#10b981' },
                  { key: 'working', label: 'In progress', value: progress.working, color: '#6366f1' },
                  { key: 'todo', label: 'Not started', value: progress.notStarted, color: '#e2e8f0' },
                ]} />
              <div className="flex flex-col gap-1.5">
                {[
                  ['Completed', progress.completed, '#10b981'],
                  ['In progress', progress.working, '#6366f1'],
                  ['Not started', progress.notStarted, '#cbd5e1'],
                ].map(([label, n, color]) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="min-w-0 flex-1 text-[11px] text-slate-600">{label}</span>
                    <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-700">{nf.format(n)}</span>
                  </div>
                ))}
                <p className="mt-1 text-[10px] text-slate-400">of {nf.format(progress.total)} derived findings</p>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {areaMoves.length ? (
          <Panel title="Improvement by area" sub={`Movement ${sinceLabel}. Bar length is how far it moved, colour is which way.`}>
            <div className="mt-3 flex flex-col gap-2">
              {areaMoves.map((a) => (
                <div key={a.id} className="flex items-center gap-2">
                  <span className="w-36 shrink-0 truncate text-[11px] text-slate-600">{a.label}</span>
                  <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <span className={`block h-full rounded-full ${a.d.improved == null ? 'bg-slate-300' : a.d.improved ? 'bg-emerald-500' : 'bg-red-500'}`}
                      style={{ width: `${(Math.abs(a.d.change) / maxAreaMove) * 100}%` }} />
                  </span>
                  <span className={`w-16 shrink-0 text-right text-[11px] font-semibold tabular-nums ${moveCls(a.d.improved)}`}>
                    {a.d.change === 0 ? '—' : `${arrow(a.d.change)} ${Math.abs(Math.round(a.d.change * 10) / 10)}${a.unit === 'pp' ? 'pp' : ''}`}
                  </span>
                </div>
              ))}
              {areaMoves.length < AREAS.length && (
                <p className="mt-1 text-[10px] text-amber-700">
                  {AREAS.filter((a) => !areaMoves.some((m) => m.id === a.id)).map((a) => a.label).join(', ')}
                  {' '}not shown — no value in one of the two readings.
                </p>
              )}
            </div>
          </Panel>
        ) : (
          <GapTile title="Improvement by area"
            why="Each area's movement is a difference between two readings — coverage, routing, exposures, awareness, hygiene. The current value of each is on the Executive overview; only the earlier one is missing.">
            <div className="mt-3 flex flex-col gap-2 opacity-50">
              {AREAS.map((a) => (
                <div key={a.id} className="flex items-center gap-2">
                  <span className="w-32 shrink-0 truncate text-[11px] text-amber-900">{a.label}</span>
                  <span className="h-1.5 min-w-0 flex-1 rounded-full bg-amber-200" />
                  <span className="w-8 shrink-0 text-right text-[11px] font-semibold text-amber-700">—</span>
                </div>
              ))}
            </div>
          </GapTile>
        )}

        {riskMoves.length ? (
          <Panel title="Top risk trends" sub={`Ranked by how far each moved ${sinceLabel}. Lower is better for all of these.`}>
            <div className="mt-3 flex flex-col gap-1.5">
              {riskMoves.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-[11px] text-slate-700">{r.label}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-400">{nf.format(latest[r.key])}</span>
                  <span className={`w-14 shrink-0 text-right text-[11px] font-semibold tabular-nums ${moveCls(r.d.improved)}`}>
                    {r.d.change === 0 ? 'flat' : `${arrow(r.d.change)} ${nf.format(Math.abs(r.d.change))}`}
                  </span>
                </div>
              ))}
            </div>
          </Panel>
        ) : (
          <GapTile title="Top risk trends"
            why="A ranked list of which risks are growing and which are shrinking. The current level of each is on the Executive overview; the direction needs an earlier reading.">
            <div className="mt-3 flex flex-col gap-1.5 opacity-50">
              {RISKS.slice(0, 5).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded border border-amber-200 px-2 py-1">
                  <span className="truncate text-[11px] text-amber-900">{r.label}</span>
                  <span className="shrink-0 text-[11px] font-semibold text-amber-700">—</span>
                </div>
              ))}
            </div>
          </GapTile>
        )}
      </div>
    </ShadowShell>
  )
}
