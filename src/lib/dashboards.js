// Coverage and governed/ungoverned computation.
//
// Written for the old Coverage Confidence dashboard, which no longer exists; the
// three /dashboard screens and the Insights index all read these now, and the
// estate size it needs is entered in Settings.
//
// Ground rule: every number here traces to a field in a real response, and
// anything that is a page sample rather than a population says so. Discovery
// fetches one page per feed, so a count is only trustworthy when the server
// reports it — `totalCount`, `pagination.totalItems`, or a server-side
// aggregate like /analytics/top-apps. Row counts off a 50-row page are floors,
// never totals, and are labelled `sampled`.
//
// The one thing the API cannot supply is a denominator. Coverage is
// observed ÷ estate, and the estate size (fleet, licensed users) lives in
// whatever the customer uses for asset management. It is entered in the UI and
// stored locally; until then, surfaces report observed counts with no
// percentage rather than an invented one.

const DENOM_KEY = 'discovery.coverage.denominators'

export function readDenominators() {
  try { return { devices: null, users: null, ...JSON.parse(localStorage.getItem(DENOM_KEY) || '{}') } }
  catch { return { devices: null, users: null } }
}

export function writeDenominators(d) {
  localStorage.setItem(DENOM_KEY, JSON.stringify(d))
  window.dispatchEvent(new CustomEvent('discovery:denominators'))
}

// Feeds this dashboard reads. Claude Monitoring is deliberately included even
// though it has no endpoint — a blind surface has to appear as a gap, not go
// missing from the page.
export const COVERAGE_FEEDS = [
  'spm-connections', 'endpoint', 'browser-events', 'shadow-ai-top-apps',
  'gateway-monitoring', 'token-consumption', 'mcp-request-log',
  'inventory-agents', 'inventory-external-agents', 'inventory-models', 'inventory-tools',
]

const ok = (r) => r?.status === 'ok'
const rows = (r) => (ok(r) ? r.rows || [] : [])
// Server-reported population if there is one, else the rows we hold.
const population = (r) => (ok(r) ? (r.total != null ? r.total : (r.rows || []).length) : null)
const isSample = (r) => Boolean(ok(r) && r.total != null && r.total > (r.rows || []).length)

/* ------------------------------ surfaces ------------------------------ */

// One row per discovery surface: what it observed, against what (if known).
// `state` follows the deck's three honest states — Active, Pilot, Gap.
export function coverageSurfaces(results, denom = {}) {
  const endpoint = results['endpoint']
  const browser = results['browser-events']
  const apps = results['shadow-ai-top-apps']
  const gateway = results['gateway-monitoring']
  const conns = results['spm-connections']
  const mcp = results['mcp-request-log']

  // Browser users overlap across apps, so summing uniqueUserCount would
  // double-count. The largest single app is a floor on distinct users.
  const browserUsers = rows(apps).reduce((n, a) => Math.max(n, a.uniqueUserCount || 0), 0)

  const devices = rows(endpoint)
  const enforced = devices.filter((d) => /enforce/i.test(String(d.policyMode ?? ''))).length
  const connRows = rows(conns)
  const connActive = connRows.filter((c) => /active|connected|healthy|success/i.test(String(c.status ?? c.state ?? ''))).length

  return [
    {
      key: 'endpoint', label: 'Endpoint agent',
      blurb: 'Devices reporting apps, MCP servers, secrets and policy state',
      observed: devices.length, unit: 'devices', denominator: denom.devices,
      detail: devices.length ? `${enforced} under an enforce policy` : null,
      state: !ok(endpoint) ? 'gap' : devices.length === 0 ? 'gap' : enforced < devices.length ? 'pilot' : 'active',
      feedId: 'endpoint', sampled: isSample(endpoint), error: endpoint?.error,
    },
    {
      key: 'browser', label: 'Browser extension',
      blurb: 'AI sites visited, prompts and policy actions',
      observed: browserUsers, unit: 'users', denominator: denom.users,
      detail: population(browser) != null ? `${population(browser).toLocaleString()} events captured` : null,
      floor: true, // users overlap across apps, so this is a lower bound
      state: !ok(browser) ? 'gap' : browserUsers === 0 ? 'gap' : browserUsers < 10 ? 'pilot' : 'active',
      feedId: 'browser-events', sampled: false, error: browser?.error,
    },
    {
      key: 'gateway', label: 'Gateway',
      blurb: 'Model traffic routed through governance',
      observed: population(gateway), unit: 'requests', denominator: null,
      detail: 'Every request here is governed by definition',
      state: !ok(gateway) ? 'gap' : population(gateway) > 0 ? 'active' : 'pilot',
      feedId: 'gateway-monitoring', sampled: isSample(gateway), error: gateway?.error,
    },
    {
      key: 'mcp', label: 'MCP gateway',
      blurb: 'Tool calls through the MCP gateway, last 7 days',
      observed: population(mcp), unit: 'calls', denominator: null,
      detail: null,
      state: !ok(mcp) ? 'gap' : population(mcp) > 0 ? 'active' : 'pilot',
      feedId: 'mcp-request-log', sampled: isSample(mcp), error: mcp?.error,
    },
    {
      key: 'connectors', label: 'Cloud connectors',
      blurb: 'Posture-management connections to cloud AI platforms',
      observed: connActive, unit: 'connected', denominator: connRows.length || null,
      detail: connRows.length ? `${connRows.length} configured` : null,
      state: !ok(conns) ? 'gap' : connRows.length === 0 ? 'gap' : connActive === connRows.length ? 'active' : 'pilot',
      feedId: 'spm-connections', sampled: isSample(conns), error: conns?.error,
    },
    {
      key: 'claude', label: 'Claude telemetry',
      blurb: 'Claude Code / Cowork session depth',
      observed: null, unit: 'sessions', denominator: null,
      detail: 'No endpoint captured — this surface is blind',
      state: 'gap', feedId: 'claude-monitoring', sampled: false,
    },
  ]
}

// Coverage % only where a denominator has been supplied. No denominator, no
// percentage — the alternative is inventing the number the metric turns on.
export const surfacePct = (s) =>
  (s.denominator && s.observed != null ? Math.min(100, Math.round((s.observed / s.denominator) * 100)) : null)

// Headline coverage is the mean of the surfaces that can be measured. If none
// can, it is null and the UI asks for the estate size instead of guessing.
export function overallCoverage(surfaces) {
  const pcts = surfaces.map(surfacePct).filter((p) => p != null)
  if (!pcts.length) return { pct: null, measured: 0, total: surfaces.length }
  return {
    pct: Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length),
    measured: pcts.length,
    total: surfaces.length,
  }
}

/* ------------------------- governed vs ungoverned ------------------------- */

// Two units, because mixing them would be the fabrication. "Applications" is
// the like-for-like view — one AI app is one AI app whichever surface saw it,
// and it maps straight onto the classification rule "app not in approved
// inventory". "Activity" counts interactions, which is what the estate actually
// does, but a gateway API request and a browser page event are not the same
// thing, so that view carries the caveat rather than hiding it.
export const GOVERNANCE_UNITS = {
  applications: {
    label: 'Applications',
    blurb: 'Distinct AI assets. Governed means registered inside Airia; discovered elsewhere does not count as governed.',
    caveat: null,
  },
  activity: {
    label: 'Activity',
    blurb: 'AI interactions by the path they took.',
    caveat: 'Slices come from different surfaces: gateway requests are API calls, browser events are page interactions. Read the shape, not the ratio.',
  },
}

export function governanceSplit(results, unit = 'applications') {
  if (unit === 'applications') {
    // Registered INSIDE Airia is the governed set. External agents are, by the
    // catalog's own definition, "agents discovered outside Airia" — discovered
    // is not governed, so they sit on the ungoverned side rather than padding
    // the governed one.
    const registered = ['inventory-agents', 'inventory-models', 'inventory-tools']
      .reduce((n, id) => n + (population(results[id]) ?? 0), 0)
    const external = population(results['inventory-external-agents'])
    const shadow = population(results['shadow-ai-top-apps'])
    if (!registered && !external && !shadow) return null
    return {
      unit,
      slices: [
        { key: 'inventory', label: 'Registered in Airia', value: registered, tone: 'governed',
          source: '/v1/AiAssets — internal agents, models and tools defined inside the platform' },
        { key: 'external', label: 'Discovered outside Airia', value: external ?? 0, tone: 'ungoverned',
          source: '/v1/AiAssets?assetsFilter=ExternalAgent — Bedrock, Copilot Studio, Azure Foundry, n8n, GitHub' },
        { key: 'shadow', label: 'Shadow apps in the browser', value: shadow ?? 0, tone: 'ungoverned',
          source: '/v1/ShadowAiEvents/analytics/top-apps — distinct AI apps seen by the extension' },
      ],
    }
  }

  const gateway = population(results['gateway-monitoring'])
  const browser = population(results['browser-events'])
  const mcp = population(results['mcp-request-log'])
  if (gateway == null && browser == null) return null
  return {
    unit,
    slices: [
      { key: 'gateway', label: 'Routed via gateway', value: gateway ?? 0, tone: 'governed',
        source: '/v1/Feed/gateway/v2 — totalCount, every request governed by definition' },
      { key: 'mcp', label: 'Via MCP gateway', value: mcp ?? 0, tone: 'governed',
        source: '/api/v1/RequestLog on the MCP gateway host, last 7 days' },
      { key: 'browser', label: 'Outside the gateway', value: browser ?? 0, tone: 'ungoverned',
        source: '/v1/ShadowAiEvents — pagination.totalItems, AI usage the extension saw in the browser' },
    ],
  }
}

export function splitTotals(split) {
  if (!split) return null
  const total = split.slices.reduce((n, s) => n + (s.value || 0), 0)
  const ungoverned = split.slices.filter((s) => s.tone === 'ungoverned').reduce((n, s) => n + (s.value || 0), 0)
  return { total, ungoverned, ungovernedPct: total ? (ungoverned / total) * 100 : 0 }
}

/* --------------------------------- gaps --------------------------------- */

// What is stopping this dashboard being complete, in the order worth fixing.
export function knownGaps(results, surfaces) {
  const gaps = []
  for (const s of surfaces) {
    if (s.state !== 'gap') continue
    gaps.push({
      label: s.label,
      why: s.error ? s.error : s.feedId === 'claude-monitoring' ? 'No endpoint captured for this surface' : 'Returned no data',
      feedId: s.feedId,
    })
  }
  if (!readDenominators().devices || !readDenominators().users) {
    gaps.push({ label: 'Estate size not set', why: 'Coverage needs a denominator — no API supplies fleet size or licensed users', feedId: null })
  }
  const sampled = COVERAGE_FEEDS.filter((id) => isSample(results[id]))
  if (sampled.length) {
    gaps.push({ label: `${sampled.length} feed${sampled.length > 1 ? 's' : ''} read as a sample`, why: 'Discovery fetches one page; server-reported totals are used where available', feedId: null })
  }
  return gaps
}
