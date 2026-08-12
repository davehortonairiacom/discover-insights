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
import { kindOf } from './findings'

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

// Split a deduplicated set of violation rows into the two scored buckets.
//
// The three violation feed ids share one endpoint and one bitmask, so passing a
// per-feed count for each double-counted every row. Callers now pass the deduped
// rows and this splits them on the row's OWN type field where the response
// carries one; where it does not, everything scores once in the data-loss bucket
// rather than twice. Returns nulls when nothing was read, which is a different
// claim from zero findings.
// Classification lives in lib/findings so the score and the findings list that
// sits under it cannot disagree about what a row is.
//
// Only the two scored categories are recognised positively. Responsible-AI rows
// are deliberately in neither: there is no RAI deduction, and folding them into
// data-loss would inflate a score this page prints as an explanation.
// A row whose type is absent or unrecognised is NOT quietly filed as data-loss —
// that would assert "Security: 0" about a set that may well contain security
// violations. It is counted separately so the deduction can name it.
export function violationBuckets(rows) {
  if (rows == null) return { dlpCount: null, secCount: null, unclassified: 0 }
  let dlp = 0
  let sec = 0
  let unclassified = 0
  for (const r of rows) {
    const k = kindOf(r)
    if (k === 'DLP') dlp += 1
    else if (k === 'Security') sec += 1
    else if (k === 'Responsible AI') continue
    else unclassified += 1
  }
  return { dlpCount: dlp, secCount: sec, unclassified }
}

// `dlpCount` / `secCount` are null when the feed did not answer.
export function appRisk({ events = 0, blocked = 0, dlpCount = null, secCount = null, unclassified = 0, grants = 0, securityScore = null }) {
  const blockedShare = events ? blocked / events : 0
  // Unclassified rows still cost something — they are real violations — but they
  // are named, so a reader can see the split is inferred rather than reported.
  const dlpTotal = dlpCount == null ? null : dlpCount + unclassified
  const deductions = [
    {
      label: `Blocked traffic share (${Math.round(blockedShare * 100)}% of ${events} events)`,
      points: Math.round(40 * blockedShare),
    },
    {
      label: dlpTotal == null
        ? 'DLP violations mentioning the app (feed unavailable)'
        : `DLP violations mentioning the app (${dlpTotal}${unclassified ? `, ${unclassified} of unstated type` : ''})`,
      points: Math.min(25, 5 * (dlpTotal || 0)),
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
