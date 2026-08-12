// The roll-up on /insights: one headline number per Insights dashboard.
//
// Each metric re-derives from the same feed rows its own dashboard reads, by
// the same rule — so the tile and the page cannot disagree. The roll-up is
// never given a private definition of a number, and never a number no
// dashboard stands behind: where a page's headline needs a formula (the
// governed share, the remediation queue), the shared primitive is reused
// rather than re-invented.
import { rowsOf, popOf, answered } from './useDashboardFeeds'
import { severityOf, sevRank, userOf, rowMentions, allViolationRows } from './findings'
import { classifyApp, tierMeta } from './sanctions'
import { deriveRemediationItems, remediationFor } from './remediation'
import { BETA, betaById } from './insightsBeta'

const nf = new Intl.NumberFormat()
const money = (n) => `$${nf.format(Math.round(Number(n) || 0))}`
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// Every feed any beta dashboard reads. The roll-up loads the union once
// instead of nine overlapping sets.
export const ROLLUP_FEEDS = [...new Set(BETA.flatMap((b) => b.feeds))]

// The observed estate with its governance tier — the Shadow vs Governed rule,
// applied here the same way the Remediation queue applies it. Exported because
// the Shadow AI dashboard ranks ungoverned apps by the same rule; a second
// definition of "governed" is exactly what this file exists to prevent.
export function estateOf(results, sanctions, apps) {
  const topApps = rowsOf(results['shadow-ai-top-apps'])
  const win = new Map()
  for (const e of rowsOf(results['browser-events'])) {
    if (!e.sourceApplication) continue
    const r = win.get(e.sourceApplication) || { events: 0, enforced: 0 }
    r.events += 1
    if (/block|warn|deny|redirect/i.test(String(e.actionTaken || ''))) r.enforced += 1
    win.set(e.sourceApplication, r)
  }
  const endpointNames = rowsOf(results['endpoint-apps']).map((a) => norm(a.name)).filter(Boolean)
  const grants = rowsOf(results['cloud-ai-platform']).filter((g) => g.isAIService)
  const names = [...new Set([...topApps.map((a) => a.sourceApplication), ...win.keys()])].filter(Boolean)
  return names.map((name) => {
    const w = win.get(name)
    const n = norm(name)
    const domain = apps.find((a) => a.name === name)?.domain || null
    const tier = classifyApp({
      sanction: sanctions[name] || null,
      enforcedShare: w?.events ? w.enforced / w.events : 0,
      onEndpoint: endpointNames.some((d) => d.includes(n) || n.includes(d)),
      hasGrant: grants.some((g) => rowMentions(g, name, domain)),
    })
    return { name, tier, weight: topApps.find((a) => a.sourceApplication === name)?.eventCount ?? w?.events ?? 0 }
  })
}

// Deduped: the three ids are one endpoint, so a plain concat would triple.
const violationRows = (results) => allViolationRows(results, rowsOf)

// Identities the surfaces actually saw — events, AI-service grants, or a name
// on a violation. The directory alone doesn't put someone in the AI estate
// (the User Risk rule). Values are event counts, which is what tells a
// deactivated account apart from a merely listed one.
function identitiesOf(results) {
  const seen = new Map()
  const add = (email, events = 0) => {
    if (email) seen.set(email, (seen.get(email) || 0) + events)
  }
  for (const e of rowsOf(results['browser-events'])) add(e.userEmail, 1)
  for (const g of rowsOf(results['cloud-ai-platform'])) {
    if (g.isAIService) add(g.userIdentifier)
  }
  for (const r of violationRows(results)) add(userOf(r))
  return seen
}

// Mark fills, as hex — the animated chart primitives paint SVG and inline
// styles, so a Tailwind class name is no use to them.
const CLS = {
  good: '#10b981',
  bad: '#ef4444',
  high: '#f97316',
  warn: '#f59e0b',
  info: '#6366f1',
  alt: '#0ea5e9',
}

// A tile's mini chart, in the two shapes the roll-up needs: a part-to-whole
// split, and a top-five ranking. Both return null when there is nothing to
// draw, so an unanswered feed leaves the tile a bare number rather than an
// empty axis claiming zero.
const split = (parts) =>
  parts.reduce((n, p) => n + (p.value || 0), 0) > 0 ? { kind: 'split', parts } : null

const bars = (items, { caption, color = CLS.info } = {}) => {
  const top = items
    .filter((i) => i.label && i.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)
    .map((i) => ({ color, ...i }))
  return top.length ? { kind: 'bars', caption, items: top } : null
}

// Severity counts by the same sevRank buckets the dashboards chip with, so a
// tile and its page can't disagree on what counts as critical.
const severityBars = (severities, caption) => {
  const buckets = [
    ['Critical', 4, CLS.bad],
    ['High', 3, CLS.high],
    ['Medium', 2, CLS.warn],
    ['Low', 1, CLS.alt],
  ]
  // Deliberately NOT via bars(): that sorts by value, which is correct for a
  // ranking and wrong for an ordinal scale. Severity order is the whole point of
  // the chart, so the buckets keep theirs and only empty ones are dropped.
  const items = buckets
    .map(([label, rank, color]) => ({
      label,
      color,
      value: severities.filter((s) => sevRank(s) === rank).length,
    }))
    .filter((b) => b.value > 0)
  return items.length ? { kind: 'bars', caption, items } : null
}

// One metric per dashboard, keyed by beta id. `ctx` carries what only the page
// can supply: the local sanction register, the local remediation statuses, and
// the app list with domains (domain resolution lives in the icon component).
const METRICS = {
  'ai-discovery': (r) => ({
    label: 'AI apps observed',
    value: answered(r['shadow-ai-top-apps']) ? nf.format(rowsOf(r['shadow-ai-top-apps']).length) : null,
    sub: r['browser-events']
      ? `${nf.format(popOf(r['browser-events']))} browser events behind them`
      : 'server-side top-apps aggregation',
    hint: 'The top-apps aggregation is computed server-side and capped at the top 20 by events.',
    chart: bars(
      rowsOf(r['shadow-ai-top-apps']).map((a) => ({
        label: a.sourceApplication,
        value: Number(a.eventCount) || 0,
      })),
      { caption: 'Top apps by events' },
    ),
  }),

  'exec-adoption': (r) => {
    const byApp = new Map()
    for (const e of rowsOf(r['browser-events'])) {
      if (!e.sourceApplication || !e.userEmail) continue
      if (!byApp.has(e.sourceApplication)) byApp.set(e.sourceApplication, new Set())
      byApp.get(e.sourceApplication).add(e.userEmail)
    }
    return {
      label: 'Active AI users, 30d',
      value: answered(r['cost-users']) ? nf.format(popOf(r['cost-users'])) : null,
      sub: 'identities in the 30-day per-user rollup',
      chart: bars(
        [...byApp].map(([label, users]) => ({ label, value: users.size })),
        { caption: 'Distinct users by app', color: CLS.alt },
      ),
    }
  },

  'exec-governance': (r) => {
    const users = rowsOf(r['users'])
    const former = users.filter((u) => u.isActive === false)
    return {
      label: 'Former accounts still listed',
      value: answered(r['users']) ? nf.format(former.length) : null,
      tone: former.length ? 'bad' : 'ok',
      sub: answered(r['users']) ? `of ${nf.format(users.length)} in the directory` : 'deactivated accounts in /v1/Users',
      chart: split([
        { label: 'Active', value: users.length - former.length, color: CLS.good },
        { label: 'Former', value: former.length, color: CLS.bad },
      ]),
    }
  },

  'user-risk': (r) => {
    const seen = identitiesOf(r)
    const directory = new Map(rowsOf(r['users']).map((u) => [u.email, u]))
    const former = [...seen].filter(([email, events]) => events > 0 && directory.get(email)?.isActive === false)
    return {
      label: 'Identities in the AI estate',
      value: answered(r['browser-events']) ? nf.format(seen.size) : null,
      tone: former.length ? 'bad' : undefined,
      sub: former.length
        ? `${nf.format(former.length)} deactivated but still generating traffic`
        : 'seen in events or OAuth grants',
      chart: split([
        { label: 'In good standing', value: seen.size - former.length, color: CLS.info },
        { label: 'Deactivated', value: former.length, color: CLS.bad },
      ]),
    }
  },

  'shadow-governed': (r, { sanctions, apps }) => {
    const estate = estateOf(r, sanctions, apps)
    const total = estate.reduce((n, a) => n + a.weight, 0)
    const governedWeight = estate.filter((a) => tierMeta(a.tier).governed).reduce((n, a) => n + a.weight, 0)
    const unmanaged = estate.filter((a) => !tierMeta(a.tier).governed)
    const pct = total ? Math.round((governedWeight / total) * 100) : null
    return {
      label: 'Governed share',
      value: pct != null ? `${pct}%` : null,
      tone: pct == null ? undefined : pct >= 70 ? 'ok' : pct >= 35 ? 'warn' : 'bad',
      sub: estate.length ? `${nf.format(unmanaged.length)} of ${nf.format(estate.length)} apps unmanaged` : 'no observed traffic',
      hint: 'Traffic-weighted: events to sanctioned, diverted, blocked, or policy-enforced apps over all observed events.',
      chart: split([
        { label: 'Governed', value: governedWeight, color: CLS.good },
        { label: 'Shadow', value: total - governedWeight, color: CLS.bad },
      ]),
    }
  },

  'privacy-exposure': (r) => {
    const critical = violationRows(r).filter((v) => sevRank(severityOf(v)) >= 3)
    const dlp = rowsOf(r['dlp-violations'])
    return {
      label: 'DLP violations',
      value: answered(r['dlp-violations']) ? nf.format(dlp.length) : null,
      tone: critical.length ? 'bad' : dlp.length ? 'warn' : 'ok',
      sub: answered(r['dlp-violations']) ? `${nf.format(critical.length)} critical or high across all three feeds` : 'loaded window',
      chart: severityBars(violationRows(r).map(severityOf), 'Violations by severity'),
    }
  },

  'platform-mcp': (r) => {
    const tools = rowsOf(r['mcp-tools'])
    const unrouted = tools.filter((t) => t.routeThroughACC === false)
    const share = tools.length ? Math.round(((tools.length - unrouted.length) / tools.length) * 100) : null
    return {
      label: 'Gateway-routed MCP tools',
      value: share != null ? `${share}%` : null,
      tone: share == null ? undefined : unrouted.length ? 'warn' : 'ok',
      sub: tools.length ? `${nf.format(unrouted.length)} of ${nf.format(tools.length)} connect directly` : 'no tools registered',
      chart: split([
        { label: 'Via gateway', value: tools.length - unrouted.length, color: CLS.good },
        { label: 'Direct', value: unrouted.length, color: CLS.warn },
      ]),
    }
  },

  'finops-spend': (r) => {
    const models = rowsOf(r['cost-models'])
    return {
      label: 'Model spend, 30d',
      value: answered(r['cost-models']) ? money(models.reduce((n, m) => n + (Number(m.totalCost) || 0), 0)) : null,
      sub: `across ${nf.format(models.length)} loaded models — a floor, not a total`,
      chart: bars(
        models.map((m) => ({
          label: m.modelName,
          value: Number(m.totalCost) || 0,
          display: money(m.totalCost),
        })),
        { caption: 'Top models by spend' },
      ),
    }
  },

  remediation: (r, { sanctions, apps, remediation }) => {
    // The queue derives from eleven feeds, so an empty one is only a real zero
    // once at least one of them has answered — otherwise it reads as "nothing
    // to fix" when the truth is "nothing was read".
    const anyFeedAnswered = betaById('remediation').feeds.some((id) => answered(r[id]))
    const items = deriveRemediationItems(r, { apps, sanctions })
    const open = items.filter((i) => remediationFor(remediation, i.key).status === 'open')
    const critOpen = open.filter((i) => sevRank(i.severity) >= 3)
    return {
      label: 'Open findings',
      value: anyFeedAnswered ? nf.format(open.length) : null,
      tone: !anyFeedAnswered ? undefined : open.length ? 'bad' : 'ok',
      sub: anyFeedAnswered
        ? `${nf.format(items.length)} derived · ${nf.format(critOpen.length)} critical or high`
        : 'derived on load from eleven feeds',
      chart: anyFeedAnswered ? severityBars(open.map((i) => i.severity), 'Open by severity') : null,
    }
  },
}

// Null value means the feed behind the number hasn't answered — the tile
// prints a dash rather than a zero, which is a different claim.
export const rollupMetric = (betaId, results, ctx) => METRICS[betaId]?.(results, ctx) || null
