// How hard is this dashboard to populate from the data model as it stands?
//
// Every input is something already declared or already documented — the widget
// statuses in insightsBeta, the verified flag in the feed catalog, and the joins
// and local-only inputs in provenance. Nothing here is a new judgement; the score
// just makes the existing ones add up, and prints its own arithmetic the way the
// per-app and posture scores do.
//
// It answers "could this be populated well?", which is not the same question as
// "did the feeds answer this run" — that is what lib/verify measures. A dashboard
// can score badly here while every feed responds perfectly, because the problem
// is that the fields needed do not exist at all.
import { BETA, betaById } from './insightsBeta.js'
import { feedById } from './feeds.js'
import { PROVENANCE, RULES, provenanceFor } from './provenance.js'

// Weights, chosen so the worst case lands near zero and each factor's ceiling
// reflects how load-bearing it is. Missing fields outrank everything: a fragile
// join can be tightened, but a field that does not exist cannot be conjured.
const W = {
  gaps: 30,
  partials: 15,
  unconfirmed: 20,
  joins: 20,
  local: 15,
}

export const BANDS = [
  { key: 'straightforward', label: 'Straightforward', min: 80, color: '#10b981', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200', blurb: 'Every widget maps to a confirmed field.' },
  { key: 'workable', label: 'Workable', min: 60, color: '#84cc16', chip: 'bg-lime-50 text-lime-700 ring-lime-200', blurb: 'Buildable, with caveats worth reading.' },
  { key: 'stretch', label: 'Needs work', min: 40, color: '#f59e0b', chip: 'bg-amber-50 text-amber-700 ring-amber-200', blurb: 'Several numbers rest on inference or unconfirmed feeds.' },
  { key: 'blocked', label: 'Largely blocked', min: 0, color: '#ef4444', chip: 'bg-red-50 text-red-700 ring-red-200', blurb: 'Key fields do not exist in the catalog at all.' },
]
export const bandOf = (score) => BANDS.find((b) => score >= b.min) || BANDS[BANDS.length - 1]

const isWholeRow = (how) => String(how).includes('whole-row')
const isSubstring = (how) => String(how).includes('normalised substring')

/**
 * Score one dashboard. Returns null for an id with neither a catalog entry nor
 * provenance, so callers can simply not render a badge.
 */
export function buildability(dashboardId) {
  const entry = betaById(dashboardId)
  const doc = provenanceFor(dashboardId)
  if (!entry && !doc) return null

  const widgets = entry?.widgets || []
  const gaps = widgets.filter((w) => w.status === 'gap')
  const partials = widgets.filter((w) => w.status === 'partial')

  const feedIds = entry?.feeds || [...new Set((doc?.components || []).flatMap((c) => (c.reads || []).map((r) => r.feed)))]
  const unconfirmed = feedIds.filter((id) => feedById(id)?.verified !== 'live')

  const allJoins = (doc?.components || []).flatMap((c) => c.joins || [])
  const wholeRow = allJoins.filter((j) => isWholeRow(j.how))
  const substring = allJoins.filter((j) => isSubstring(j.how))
  const localComponents = (doc?.components || []).filter((c) => c.local?.length)

  // Each deduction is proportional and capped, so one bad factor cannot sink a
  // dashboard on its own and the arithmetic stays legible.
  const parts = [
    {
      key: 'gaps',
      label: widgets.length ? `${gaps.length} of ${widgets.length} widgets have no field behind them` : 'No widget catalog for this page',
      points: widgets.length ? Math.round(W.gaps * (gaps.length / widgets.length)) : 0,
      max: W.gaps,
    },
    {
      key: 'partials',
      label: widgets.length ? `${partials.length} of ${widgets.length} rely on a proxy or an unconfirmed field` : 'n/a',
      points: widgets.length ? Math.round(W.partials * (partials.length / widgets.length)) : 0,
      max: W.partials,
    },
    {
      key: 'unconfirmed',
      label: feedIds.length ? `${unconfirmed.length} of ${feedIds.length} feeds are documented but unconfirmed` : 'Reads no feed',
      points: feedIds.length ? Math.round(W.unconfirmed * (unconfirmed.length / feedIds.length)) : 0,
      max: W.unconfirmed,
    },
    {
      key: 'joins',
      label: allJoins.length
        ? `${wholeRow.length} whole-row searches and ${substring.length} substring matches stand in for missing keys`
        : 'No cross-feed joins needed',
      points: Math.min(W.joins, wholeRow.length * 4 + substring.length * 2),
      max: W.joins,
    },
    {
      key: 'local',
      label: localComponents.length
        ? `${localComponents.length} panel${localComponents.length === 1 ? '' : 's'} depend on browser-local state with no endpoint`
        : 'No local-only dependencies',
      points: Math.min(W.local, localComponents.length * 5),
      max: W.local,
    },
  ]

  const score = Math.max(0, 100 - parts.reduce((n, p) => n + p.points, 0))

  return {
    id: dashboardId,
    name: entry?.name || dashboardId,
    score,
    band: bandOf(score),
    parts,
    counts: {
      widgets: widgets.length,
      gaps: gaps.length,
      partials: partials.length,
      feeds: feedIds.length,
      unconfirmed: unconfirmed.length,
      wholeRow: wholeRow.length,
      substring: substring.length,
      local: localComponents.length,
    },
    requirements: requirementsFor({ gaps, partials, unconfirmed, wholeRow, substring, localComponents }),
  }
}

// Turn a gap's stated reason into what would actually unblock it. The reasons are
// written by hand but they fall into a few recognisable shapes, and naming the
// specific thing needed is the difference between an actionable line and "improve
// the data". Anything unrecognised falls through to the honest general answer.
function neededForGap(reason) {
  const r = String(reason || '')
  if (/no captured endpoint|has no endpoint|no endpoint/i.test(r)) {
    return 'An endpoint. The capability exists in the product but no request has been captured for it, so there is nothing to call — this is a capture or spec task, not a data-modelling one.'
  }
  if (/no .{0,30}history|snapshot only/i.test(r)) {
    return 'A stored history. The current value is readable; what is missing is any record of previous values, so either the API retains them or the app persists a periodic snapshot.'
  }
  if (/tenant-level only/i.test(r)) {
    return 'A per-entity version of an endpoint that currently answers only for the whole tenant. The data exists at the wrong granularity to attribute.'
  }
  if (/no framework mapping|no mapping/i.test(r)) {
    return 'A mapping table, which is reference data rather than telemetry. It could live in the app rather than the API, provided somebody owns keeping it current.'
  }
  if (/no (department|org-unit|cost-cent)/i.test(r)) {
    return 'A department or cost-centre attribute on the identity, most naturally on /v1/Users so every per-user rollup inherits it. Without it, identity is the finest cut available and no departmental view is possible.'
  }
  const field = r.match(/no ([a-z][\w -]{2,40}?) field/i)
  if (field) {
    return `A \`${field[1].trim()}\` field on the relevant feed. Everything else this widget needs is already present, so one attribute unblocks it.`
  }
  return 'A field for this on some feed. Until one exists the widget can only be asserted, not measured — which is why it is shown as a gap rather than estimated.'
}

/**
 * What would have to change for this dashboard to be worth trusting.
 *
 * Every line is derived from something already written down — a gap's stated
 * reason, a join's two sides, a feed's verification state — so the list stays
 * specific instead of turning into "improve the data".
 */
function requirementsFor({ gaps, partials, unconfirmed, wholeRow, substring, localComponents }) {
  const out = []

  for (const w of gaps) {
    out.push({
      kind: 'missing-field',
      severity: 'blocking',
      what: w.reco,
      why: w.airia,
      needed: neededForGap(w.airia),
    })
  }

  // One line per distinct pair, because the same missing key usually explains
  // several joins and repeating it obscures how few real problems there are.
  const pairs = new Map()
  for (const j of [...wholeRow, ...substring]) {
    const key = `${j.left} ↔ ${j.right}`
    if (!pairs.has(key)) pairs.set(key, { ...j, count: 0, worst: 'substring' })
    const p = pairs.get(key)
    p.count += 1
    if (isWholeRow(j.how)) p.worst = 'whole-row'
  }
  for (const [pair, j] of pairs) {
    out.push({
      kind: 'no-shared-key',
      severity: j.worst === 'whole-row' ? 'high' : 'medium',
      what: pair,
      why: j.why || 'These two feeds share no identifier, so they are matched on a value that happens to look similar.',
      needed: j.worst === 'whole-row'
        ? 'A real identifier on both sides. A whole-row string search matches any field, so an app named in unrelated free text produces a false positive and a renamed app silently drops out.'
        : 'A shared key, or a canonical name on both feeds. Substring matching over-matches short names and misses renamed ones.',
    })
  }

  for (const id of unconfirmed) {
    const f = feedById(id)
    out.push({
      kind: 'unconfirmed-feed',
      severity: 'medium',
      what: f?.name || id,
      why: f?.verified === 'documented'
        ? 'The endpoint is in the spec but no response has been captured, so the field names are inferred and read defensively.'
        : 'No endpoint has been captured for this surface at all.',
      needed: f?.verified === 'documented'
        ? `One captured response from ${f.method || 'GET'} ${f.path} against a real tenant would confirm the field names and turn every number resting on it from provisional into measured.`
        : 'An endpoint. Nothing can be read from this surface until one exists.',
    })
  }

  for (const c of localComponents) {
    out.push({
      kind: 'no-endpoint',
      severity: 'high',
      what: c.name,
      why: (c.local || []).join(' '),
      needed: 'An endpoint to persist and read this state. Today it lives in one browser, so two people see different numbers and clearing the store erases it.',
    })
  }

  const rank = { blocking: 0, high: 1, medium: 2 }
  return out.sort((a, b) => rank[a.severity] - rank[b.severity])
}

/** Every dashboard, worst first — what the index badge summarises. */
export function buildabilityAll() {
  const scored = BETA.map((b) => buildability(b.id)).filter(Boolean)
  const mean = scored.length ? Math.round(scored.reduce((n, s) => n + s.score, 0) / scored.length) : null
  return { scored: [...scored].sort((a, b) => a.score - b.score), mean, band: mean == null ? null : bandOf(mean) }
}

/** The index has no catalog entry of its own; it reports the estate mean. */
export function buildabilityForShell(dashboardId) {
  if (dashboardId === 'beta-index') {
    const all = buildabilityAll()
    if (all.mean == null) return null
    const worst = all.scored[0]
    return {
      id: 'beta-index',
      name: 'Insights Beta',
      score: all.mean,
      band: all.band,
      aggregate: all,
      parts: [],
      counts: {},
      requirements: [],
      note: `Mean across ${all.scored.length} dashboards. Hardest to populate: ${worst.name} at ${worst.score}.`,
    }
  }
  return buildability(dashboardId)
}
