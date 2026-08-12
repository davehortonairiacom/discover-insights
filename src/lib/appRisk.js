// The per-app risk score, in one place.
//
// This was inline in the App detail page, which was fine while one screen
// showed it. The discovery inventory now ranks and buckets every app by the
// same number, and two copies of a scoring rule drift — so the rule, its
// printed formula and its bands all live here and both screens read them.
//
// Start at 100 and subtract named deductions, exactly as the App detail page
// has always shown it. A violation feed that failed to load is reported as
// unavailable rather than as zero findings: those are different claims, and the
// second one flatters the app.

export const RISK_BANDS = [
  { key: 'critical', label: 'Critical', min: 0, max: 39, color: '#ef4444', chip: 'bg-red-50 text-red-700 ring-red-200' },
  { key: 'high', label: 'High', min: 40, max: 59, color: '#f97316', chip: 'bg-orange-50 text-orange-700 ring-orange-200' },
  { key: 'medium', label: 'Medium', min: 60, max: 79, color: '#f59e0b', chip: 'bg-amber-50 text-amber-700 ring-amber-200' },
  { key: 'low', label: 'Low', min: 80, max: 100, color: '#10b981', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
]

export const bandOf = (score) =>
  RISK_BANDS.find((b) => score >= b.min && score <= b.max) || RISK_BANDS[RISK_BANDS.length - 1]

// An endpoint letter grade or 0–100 score, as a penalty. No score at all is not
// a penalty — the app simply never appeared on a managed endpoint.
const gradePenaltyOf = (securityScore) => {
  if (!securityScore) return 0
  const v = String(securityScore)
  if (/^a/i.test(v)) return 0
  if (/^b/i.test(v)) return 5
  if (/^c/i.test(v)) return 10
  return 20
}

// `dlpCount` / `secCount` are null when the feed did not answer.
export function appRisk({ events = 0, blocked = 0, dlpCount = null, secCount = null, grants = 0, securityScore = null }) {
  const blockedShare = events ? blocked / events : 0
  const deductions = [
    {
      label: `Blocked traffic share (${Math.round(blockedShare * 100)}% of ${events} events)`,
      points: Math.round(40 * blockedShare),
    },
    {
      label: `DLP violations mentioning the app (${dlpCount == null ? 'feed unavailable' : dlpCount})`,
      points: Math.min(25, 5 * (dlpCount || 0)),
    },
    {
      label: `Security violations mentioning the app (${secCount == null ? 'feed unavailable' : secCount})`,
      points: Math.min(15, 5 * (secCount || 0)),
    },
    {
      label: `OAuth grants to corporate data (${grants})`,
      points: grants ? 10 : 0,
    },
    {
      label: `Endpoint security score (${securityScore || 'not on endpoints'})`,
      points: gradePenaltyOf(securityScore),
    },
  ]
  const score = Math.max(0, 100 - deductions.reduce((n, d) => n + d.points, 0))
  return {
    score,
    deductions,
    band: bandOf(score),
    flagged: deductions.filter((d) => d.points > 0).length,
  }
}
