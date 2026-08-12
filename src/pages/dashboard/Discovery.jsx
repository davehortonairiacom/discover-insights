import { useState } from 'react'
import { Link } from 'react-router-dom'
import ShadowShell from '../../components/ShadowShell'
import { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf } from '../../lib/useDashboardFeeds'
import {
  readDenominators, coverageSurfaces, overallCoverage, surfacePct,
  governanceSplit, splitTotals,
} from '../../lib/dashboards'
import {
  DASH_FEEDS, exposure, sensitiveExposures, ungovernedApps, priorityActions, signalJoins,
  postureScore, remediationProgress, postureMetrics,
} from '../../lib/dashboard'
import { usePostureHistory } from '../../lib/snapshots'
import { DEMO_DENOMINATORS } from '../../lib/demoData'
import { useSanctions } from '../../lib/sanctions'
import { useRemediation } from '../../lib/remediation'
import {
  KpiBand, ExposurePanel, GovernancePanel, UngovernedPanel, ActionsPanel, CoverageCta,
} from './panels'

const nf = new Intl.NumberFormat()

const STATE_CHIP = {
  active: { label: 'Active', cls: 'text-emerald-700', dot: 'bg-emerald-500' },
  pilot: { label: 'Pilot', cls: 'text-amber-700', dot: 'bg-amber-500' },
  gap: { label: 'Gap', cls: 'text-red-700', dot: 'bg-red-500' },
}

// The operational screen: which sensors are feeding the numbers, where AI is
// reaching sensitive data, how much of the estate answers to policy, and what
// to do first.
export default function Discovery() {
  const hook = useDashboardFeeds(DASH_FEEDS, { allowDemo: true })
  const { results } = hook
  const sanctions = useSanctions()
  const remediation = useRemediation()
  const [unit, setUnit] = useState('activity')

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const apps = [...new Set([
    ...rowsOf(results['shadow-ai-top-apps']).map((a) => a.sourceApplication),
    ...events.map((e) => e.sourceApplication),
  ])].filter(Boolean).map((name) => ({ name, domain: appDomain(name, eventDomains) }))
  const ctx = { sanctions, remediation, apps }

  // The fabricated tenant carries its own estate size; a live tenant's is entered
  // on the Coverage Confidence dashboard.
  const denom = hook.demo ? DEMO_DENOMINATORS : readDenominators()
  const surfaces = coverageSurfaces(results, denom)
  const coverage = overallCoverage(surfaces)
  const split = governanceSplit(results, unit)
  const totals = splitTotals(split)

  const exp = exposure(results)
  const posture = postureScore(results, { ungovernedPct: totals?.ungovernedPct ?? null, exposureStats: exp })
  // Recorded from every screen so history accrues wherever the user lands.
  const history = usePostureHistory(hook.demo ? 'demo' : 'live',
    postureMetrics(results, { coverage, totals, exp, posture, progress: remediationProgress(results, ctx) }), hook.complete)

  const needsDenominator = !denom.devices || !denom.users
  const weakest = surfaces.find((s) => s.state === 'gap') || surfaces.find((s) => s.state === 'pilot')

  return (
    <ShadowShell hook={hook}
      title="Shadow AI Discovery"
      subtitle="Turn discovery signals into actionable insights — what the estate is running, how much of it answers to policy, and what to fix first.">

      <KpiBand coverage={coverage} totals={totals} unit={unit} exp={exp} history={history} />

      {/* Signals feeding the numbers above, and the weakest one to close. */}
      <div className="mb-4 grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title="Discovery signals" sub="Risk numbers are only as good as the signals feeding them.">
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {surfaces.map((s) => {
                const st = STATE_CHIP[s.state]
                const pct = surfacePct(s)
                return (
                  <div key={s.key} className="rounded-lg border border-slate-200 px-3 py-2" title={s.blurb}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-700">{s.label}</span>
                      <span className={`flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wide ${st.cls}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />{st.label}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {s.observed != null
                        ? <>{nf.format(s.observed)} {s.unit}{s.floor && ' (floor)'}{pct != null && <span className="text-slate-500"> · {pct}% of estate</span>}</>
                        : s.detail || 'no signal'}
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>
        </div>
        <CoverageCta needsDenominator={needsDenominator} weakest={weakest} />
      </div>

      <div className="mb-4 grid gap-3 lg:grid-cols-3">
        <ExposurePanel exposures={sensitiveExposures(results)} />
        <GovernancePanel split={split} totals={totals} unit={unit} setUnit={setUnit} />
        <UngovernedPanel ungoverned={ungovernedApps(results, ctx)} apps={apps} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ActionsPanel actions={priorityActions(results, ctx)} />
        </div>

        <Panel title="Signal joins generating insights" sub="Each dashboard is a join across surfaces — how many of its feeds answered."
          right={<Link to="/insights" className="text-xs font-semibold text-indigo-600 hover:underline">All insights →</Link>}>
          <div className="mt-3 flex flex-col gap-2">
            {signalJoins(results).map((j) => (
              <Link key={j.id} to={j.dashboard || `/insights/${j.id}`}
                className="group rounded-lg border border-slate-200 px-3 py-2 hover:border-indigo-300">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[11px] font-semibold text-slate-600">{j.pair[0]}</span>
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="shrink-0 text-slate-300"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  <span className="truncate text-[11px] font-semibold text-slate-600">{j.pair[1]}</span>
                  <span className={`ml-auto shrink-0 rounded px-1 py-px text-[9px] font-bold ${j.live ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {j.answered}/{j.feeds}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-xs font-medium text-slate-800 group-hover:text-indigo-700">{j.name}</div>
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </ShadowShell>
  )
}
