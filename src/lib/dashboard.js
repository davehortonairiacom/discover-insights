// Computation behind the Shadow AI dashboard — the three executive screens at
// /dashboard.
//
// This file derives nothing it can borrow. Coverage, the connector strip and
// the governed/ungoverned split already exist in `dashboards.js` and are reused
// verbatim; the governance tier of an app comes from `betaRollup`'s estateOf;
// severity comes from `findings`. What is genuinely new here is the exposure
// roll-up, the ranked work queue, and the posture score.
//
// The ground rule from the rest of the app carries over: a number whose feed
// has not answered is null, not zero, and a score whose inputs are partly
// unmeasurable says so rather than flattering itself.
import { rowsOf, popOf, answered } from './useDashboardFeeds'
import { severityOf, sevRank, userOf, summaryOf, allViolationRows, VIOLATION_FEED_IDS } from './findings'
import { COVERAGE_FEEDS } from './dashboards'
import { estateOf } from './betaRollup'
import { tierMeta } from './sanctions'
import { deriveRemediationItems, remediationFor, TYPE_LABELS } from './remediation'
import { BETA } from './insightsBeta'
import { provenanceFor } from './provenance'

const nf = new Intl.NumberFormat()

// Coverage's own feed set, plus what the exposure, queue and app-ranking
// panels need. The union loads once for all three screens.
export const DASH_FEEDS = [...new Set([
  ...COVERAGE_FEEDS,
  'dlp-violations', 'security-violations', 'responsible-ai-violations',
  'users', 'cloud-ai-platform', 'endpoint-apps', 'mcp-tools',
  'cost-agents', 'cost-models', 'budget-evaluations', 'code-scanner',
])]

// Deduped: the three ids share one endpoint and one bitmask, so a plain concat
// would count every incident three times.
const violationRows = (r) => allViolationRows(r, rowsOf)
const anyViolationFeed = (r) => VIOLATION_FEED_IDS.some((id) => answered(r[id]))

/* ------------------------------- exposure ------------------------------- */

// The three exposure KPIs. Null until at least one violation feed answers —
// "no violations" and "nothing was read" are different claims.
export function exposure(results) {
  if (!anyViolationFeed(results)) return null
  const rows = violationRows(results)
  const people = new Set(rows.map(userOf).filter(Boolean))
  return {
    incidents: rows.length,
    people: people.size,
    critical: rows.filter((v) => sevRank(severityOf(v)) === 4).length,
    criticalOrHigh: rows.filter((v) => sevRank(severityOf(v)) >= 3).length,
  }
}

// "Where AI is reaching sensitive data" — violations folded by what they are
// rather than listed one per row, so the panel shows blast radius (how many
// people a single exposure touches) instead of event count.
//
// The mockup tags each exposure with a department. No feed in the catalog
// carries one, so the tag here is the directory `roles` array — the only real
// grouping dimension Airia exposes — and reads as null when a user has none.
export function sensitiveExposures(results, limit = 4) {
  if (!anyViolationFeed(results)) return null
  const directory = new Map(rowsOf(results['users']).map((u) => [u.email, u]))
  const byKind = new Map()

  for (const v of violationRows(results)) {
    const label = summaryOf(v)
    if (!byKind.has(label)) byKind.set(label, { label, people: new Set(), roles: new Set(), worst: 0, count: 0 })
    const g = byKind.get(label)
    g.count += 1
    g.worst = Math.max(g.worst, sevRank(severityOf(v)))
    const email = userOf(v)
    if (email) {
      g.people.add(email)
      for (const role of directory.get(email)?.roles || []) g.roles.add(role)
    }
  }

  return [...byKind.values()]
    .sort((a, b) => b.worst - a.worst || b.people.size - a.people.size || b.count - a.count)
    .slice(0, limit)
    .map((g) => ({
      label: g.label,
      people: g.people.size,
      count: g.count,
      worst: g.worst,
      roles: [...g.roles].slice(0, 2),
    }))
}

/* --------------------------- ungoverned estate --------------------------- */

// Top ungoverned apps by people reached, by the same tier rule the Shadow vs
// Governed ladder uses. The mockup's access chip ("reads mail / files") has no
// backing field — `cloud-ai-platform` carries an operation, not a scope — so
// the chip states the surface that saw it, which is a real distinction:
// an OAuth grant reaches corporate data, browser traffic does not.
export function ungovernedApps(results, { sanctions, apps }, limit = 5) {
  if (!answered(results['shadow-ai-top-apps'])) return null
  const estate = estateOf(results, sanctions, apps)
  const top = rowsOf(results['shadow-ai-top-apps'])
  const grants = rowsOf(results['cloud-ai-platform']).filter((g) => g.isAIService)
  const endpointNames = rowsOf(results['endpoint-apps']).map((a) => a.name).filter(Boolean)
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const loose = (a, b) => {
    const x = norm(a); const y = norm(b)
    return !!x && !!y && (x.includes(y) || y.includes(x))
  }

  return estate
    .filter((a) => !tierMeta(a.tier).governed)
    .map((a) => {
      const row = top.find((t) => t.sourceApplication === a.name)
      return {
        name: a.name,
        tier: a.tier,
        users: row?.uniqueUserCount ?? 0,
        events: a.weight,
        hasGrant: grants.some((g) => loose(g.appName, a.name)),
        onEndpoint: endpointNames.some((n) => loose(n, a.name)),
      }
    })
    .sort((a, b) => b.users - a.users || b.events - a.events)
    .slice(0, limit)
}

/* ------------------------------ work queue ------------------------------ */

// Effort, honestly. The queue's own comment names OAuth grants as the one item
// type with a documented close action; block and divert mirror browser-policy
// endpoints that no capture has produced. So effort is not a guess here — it is
// whether Airia exposes a route that closes the item.
const EFFORT = {
  oauth: { label: 'Low', note: 'documented revoke route' },
  identity: { label: 'Low', note: 'directory change' },
  budget: { label: 'Low', note: 'budget config' },
  mcp: { label: 'Medium', note: 're-register the tool through the gateway' },
  agent: { label: 'Medium', note: 'agent owner has to act' },
  violation: { label: 'Medium', note: 'policy tuning' },
  shadow: { label: 'Blocked', note: 'needs the browser policy endpoints, which have no capture' },
}

// "What to do first" — the queue's open items ranked by severity, then by how
// many people the finding touches. Impact is the item's own severity; effort
// comes from whether a close action exists.
export function priorityActions(results, { sanctions, apps, remediation }, limit = 3) {
  const items = deriveRemediationItems(results, { apps, sanctions })
  if (!items.length) return null
  return items
    .filter((i) => remediationFor(remediation, i.key).status === 'open')
    .sort((a, b) => sevRank(b.severity) - sevRank(a.severity))
    .slice(0, limit)
    .map((i) => ({
      key: i.key,
      title: i.kind,
      detail: i.suggested || i.summary || null,
      severity: i.severity,
      type: i.type,
      typeLabel: TYPE_LABELS[i.type] || i.type,
      app: i.app,
      user: i.user,
      effort: EFFORT[i.type] || { label: 'Unknown', note: 'no close action identified' },
    }))
}

// Remediation progress, from the locally-tracked statuses. Fresh sessions read
// 0% because nothing has been worked yet — which is the true answer, not a
// missing one.
export function remediationProgress(results, { sanctions, apps, remediation }) {
  const items = deriveRemediationItems(results, { apps, sanctions })
  if (!items.length) return null
  const of = (statuses) => items.filter((i) => statuses.includes(remediationFor(remediation, i.key).status)).length
  const completed = of(['resolved', 'dismissed'])
  const working = of(['acknowledged', 'in_progress'])
  return {
    total: items.length,
    completed,
    working,
    notStarted: items.length - completed - working,
    pct: items.length ? Math.round((completed / items.length) * 100) : 0,
  }
}

/* ----------------------------- posture score ----------------------------- */

// Identities the surfaces actually saw — the denominator for "people exposed".
// The directory alone does not put someone in the AI estate, which is the same
// rule the User Risk dashboard applies.
function observedIdentities(results) {
  if (!results['browser-events'] && !results['cloud-ai-platform']) return null
  const seen = new Set()
  for (const e of rowsOf(results['browser-events'])) if (e.userEmail) seen.add(e.userEmail)
  for (const g of rowsOf(results['cloud-ai-platform'])) if (g.isAIService && g.userIdentifier) seen.add(g.userIdentifier)
  return seen.size || null
}

// A composite, with its formula printed the way the per-app score prints its
// own. Start at 100 and subtract named, weighted deductions.
//
// A deduction whose feed has not answered is not scored as zero — it is
// dropped and counted as unmeasured, and the caller says the score is an upper
// bound. Silently treating an unread feed as "nothing wrong" is how a posture
// number becomes a lie.
export function postureScore(results, { ungovernedPct, exposureStats }) {
  const users = rowsOf(results['users'])
  const tools = rowsOf(results['mcp-tools'])
  const parts = []

  if (ungovernedPct != null) {
    parts.push({ id: 'governance', label: `Ungoverned activity (${Math.round(ungovernedPct)}%)`, points: Math.round(40 * (ungovernedPct / 100)), max: 40 })
  } else {
    parts.push({ id: 'governance', label: 'Ungoverned activity', points: null, max: 40 })
  }

  if (exposureStats) {
    parts.push({ id: 'critical', label: `Critical exposures (${exposureStats.critical})`, points: Math.min(20, 5 * exposureStats.critical), max: 20 })
    // Exposed people as a share of the identities the surfaces actually saw,
    // not as an absolute count: 20 exposed out of 20 and 20 out of 10,000 are
    // not the same posture, and a raw count scores them identically.
    const seen = observedIdentities(results)
    parts.push(seen
      ? { id: 'people', label: `People exposed (${exposureStats.people} of ${seen} seen)`, points: Math.round(15 * Math.min(1, exposureStats.people / seen)), max: 15 }
      : { id: 'people', label: 'People exposed', points: null, max: 15 })
  } else {
    parts.push({ id: 'critical', label: 'Critical exposures', points: null, max: 20 })
    parts.push({ id: 'people', label: 'People exposed', points: null, max: 15 })
  }

  if (answered(results['mcp-tools']) && tools.length) {
    const unrouted = tools.filter((t) => t.routeThroughACC === false).length
    parts.push({ id: 'mcp', label: `MCP tools bypassing the gateway (${unrouted} of ${tools.length})`, points: Math.round(10 * (unrouted / tools.length)), max: 10 })
  } else {
    parts.push({ id: 'mcp', label: 'MCP tools bypassing the gateway', points: null, max: 10 })
  }

  if (answered(results['users'])) {
    const former = users.filter((u) => u.isActive === false).length
    parts.push({ id: 'identity', label: `Deactivated accounts still listed (${former})`, points: Math.min(15, 5 * former), max: 15 })
  } else {
    parts.push({ id: 'identity', label: 'Deactivated accounts still listed', points: null, max: 15 })
  }

  const measured = parts.filter((p) => p.points != null)
  if (!measured.length) return null
  const unmeasured = parts.filter((p) => p.points == null)
  const score = Math.max(0, 100 - measured.reduce((n, p) => n + p.points, 0))

  return {
    score,
    grade: score >= 90 ? 'A' : score >= 80 ? 'B+' : score >= 70 ? 'B' : score >= 60 ? 'C+' : score >= 50 ? 'C' : 'D',
    parts,
    unmeasured: unmeasured.length,
    // With deductions unscored the true score can only be lower, never higher.
    upperBound: unmeasured.length > 0,
  }
}

/* ------------------------------- snapshot ------------------------------- */

// The flat reading stored in posture history. Every screen builds it the same
// way so the series stays comparable, and any metric whose feed did not answer
// stays null rather than becoming a zero that later reads as improvement.
export function postureMetrics(results, { coverage, totals, exp, posture, progress }) {
  const count = (id, fn) => (answered(results[id]) ? fn() : null)
  const tools = rowsOf(results['mcp-tools'])
  return {
    score: posture?.score ?? null,
    // A score with unmeasured deductions is an upper bound; recording the flag
    // keeps a later comparison from reading a coverage change as a real move.
    scoreUpperBound: posture?.upperBound ?? null,
    coveragePct: coverage?.pct ?? null,
    ungovernedPct: totals?.total ? Math.round(totals.ungovernedPct * 10) / 10 : null,
    incidents: exp?.incidents ?? null,
    people: exp?.people ?? null,
    critical: exp?.critical ?? null,
    closedPct: progress?.pct ?? null,
    dlp: count('dlp-violations', () => rowsOf(results['dlp-violations']).length),
    security: count('security-violations', () => rowsOf(results['security-violations']).length),
    rai: count('responsible-ai-violations', () => rowsOf(results['responsible-ai-violations']).length),
    oauthGrants: count('cloud-ai-platform', () => rowsOf(results['cloud-ai-platform']).filter((g) => g.isAIService).length),
    unroutedTools: count('mcp-tools', () => tools.filter((t) => t.routeThroughACC === false).length),
    formerAccounts: count('users', () => rowsOf(results['users']).filter((u) => u.isActive === false).length),
  }
}

// The five bands "Improvement by area" shows, each bound to a stored metric and
// the direction that counts as better. `pp` moves are percentage points; `n`
// moves are counts.
export const AREAS = [
  { id: 'coverage', label: 'Coverage', key: 'coveragePct', unit: 'pp', better: 'up' },
  { id: 'governance', label: 'Governance (routing)', key: 'ungovernedPct', unit: 'pp', better: 'down' },
  { id: 'risk', label: 'Risk (exposures)', key: 'critical', unit: 'n', better: 'down' },
  { id: 'people', label: 'People (awareness)', key: 'people', unit: 'n', better: 'down' },
  { id: 'hygiene', label: 'Security hygiene', key: 'formerAccounts', unit: 'n', better: 'down' },
]

// "Top risk trends" — ranked by how far each moved, not by how large it is.
// Lower is better for every one of these.
export const RISKS = [
  { id: 'dlp', label: 'Data-loss violations', key: 'dlp' },
  { id: 'security', label: 'Security violations', key: 'security' },
  { id: 'rai', label: 'Responsible-AI violations', key: 'rai' },
  { id: 'oauth', label: 'OAuth grants to AI services', key: 'oauthGrants' },
  { id: 'mcp', label: 'MCP tools bypassing the gateway', key: 'unroutedTools' },
  { id: 'identity', label: 'Deactivated accounts still listed', key: 'formerAccounts' },
]

/* ---------------------------- signal joins ---------------------------- */

// "Signal joins generating insights" — one row per Insights dashboard, showing a
// cross-feed join it actually depends on.
//
// This used to read the old fifteen-report catalog. That catalog and its pages are
// gone, so the panel now reads the provenance model: each row names two feeds the
// dashboard genuinely has to reconcile, and how many of its feeds answered. The
// point of the panel is unchanged — an insight is what you get from combining
// surfaces — but every row now links somewhere that exists.
export function signalJoins(results, limit = 3) {
  return BETA
    .map((b) => {
      const doc = provenanceFor(b.id)
      const joins = (doc?.components || []).flatMap((c) => c.joins || [])
      const feeds = b.feeds || []
      const answeredCount = feeds.filter((f) => answered(results[f])).length
      // Prefer a join whose two sides are both real `feed.field` references. Some
      // joins describe a whole-row search, whose sides read as prose ("an
      // email-shaped string") and make a useless label — for those, fall back to
      // the two feeds the dashboard leans on most, which is always meaningful.
      const FIELD_REF = /^[a-z][a-z0-9-]*\.[A-Za-z]/
      const j = joins.find((x) => FIELD_REF.test(String(x.left)) && FIELD_REF.test(String(x.right)))
      let pair = j ? [j.left, j.right] : ['—', '—']
      if (!j) {
        const leaned = new Map()
        for (const c of doc?.components || []) {
          for (const r of c.reads || []) leaned.set(r.feed, (leaned.get(r.feed) || 0) + 1)
        }
        const top = [...leaned.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([f]) => f)
        if (top.length === 2) pair = top
      }
      return {
        id: b.id,
        name: b.name,
        headline: b.headline,
        dashboard: `/insights/${b.id}`,
        pair,
        rule: j?.how || 'feeds this dashboard reconciles',
        joins: joins.length,
        answered: answeredCount,
        feeds: feeds.length,
        live: feeds.length > 0 && answeredCount === feeds.length,
      }
    })
    .filter((r) => r.joins > 0)
    .sort((a, b) => (b.answered / (b.feeds || 1)) - (a.answered / (a.feeds || 1)) || b.joins - a.joins)
    .slice(0, limit)
}

export const fmt = nf
