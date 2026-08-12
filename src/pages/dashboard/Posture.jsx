import { useState } from 'react'
import ShadowShell from '../../components/ShadowShell'
import { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { useDashboardFeeds, rowsOf } from '../../lib/useDashboardFeeds'
import {
  readDenominators, coverageSurfaces, overallCoverage, governanceSplit, splitTotals,
} from '../../lib/dashboards'
import {
  DASH_FEEDS, exposure, sensitiveExposures, ungovernedApps, priorityActions, postureScore,
  remediationProgress, postureMetrics,
} from '../../lib/dashboard'
import { usePostureHistory } from '../../lib/snapshots'
import { DEMO_DENOMINATORS } from '../../lib/demoData'
import { useSanctions } from '../../lib/sanctions'
import { useRemediation } from '../../lib/remediation'
import {
  KpiBand, ExposurePanel, GovernancePanel, UngovernedPanel, ActionsPanel, CoverageCta, PostureCard,
} from './panels'

// The board-facing arrangement of the same derivations the Discovery screen
// reads. It leads with the composite score and its formula rather than with the
// sensor strip, because the question here is "how are we doing" rather than
// "what is feeding this".
export default function Posture() {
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

  const denom = hook.demo ? DEMO_DENOMINATORS : readDenominators()
  const surfaces = coverageSurfaces(results, denom)
  const coverage = overallCoverage(surfaces)
  const split = governanceSplit(results, unit)
  const totals = splitTotals(split)
  const exp = exposure(results)
  const posture = postureScore(results, { ungovernedPct: totals?.ungovernedPct ?? null, exposureStats: exp })

  const history = usePostureHistory(hook.demo ? 'demo' : 'live',
    postureMetrics(results, { coverage, totals, exp, posture, progress: remediationProgress(results, ctx) }), hook.complete)

  const needsDenominator = !denom.devices || !denom.users
  const weakest = surfaces.find((s) => s.state === 'gap') || surfaces.find((s) => s.state === 'pilot')

  return (
    <ShadowShell hook={hook}
      title="Shadow AI Posture"
      subtitle="A view of the AI estate, its risks, and what is being done about them — every figure traceable to the feed behind it.">

      <KpiBand coverage={coverage} totals={totals} unit={unit} exp={exp} showBaselineGap history={history} />

      <div className="mb-4 grid gap-3 lg:grid-cols-3">
        <PostureCard posture={posture} />
        <GovernancePanel split={split} totals={totals} unit={unit} setUnit={setUnit} />
        <CoverageCta needsDenominator={needsDenominator} weakest={weakest} />
      </div>

      <div className="mb-4 grid gap-3 lg:grid-cols-2">
        <ExposurePanel exposures={sensitiveExposures(results, 5)} />
        <UngovernedPanel ungoverned={ungovernedApps(results, ctx)} apps={apps} />
      </div>

      <ActionsPanel actions={priorityActions(results, ctx)} />
    </ShadowShell>
  )
}
