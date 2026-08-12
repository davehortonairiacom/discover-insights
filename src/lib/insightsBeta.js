// Insights Beta — dashboards derived from a competitor's screens (Reco,
// demo.us.reco.ai), rebuilt on the Airia feeds this app already catalogs.
//
// Each entry records WHICH Reco screen it mirrors and, widget by widget, which
// Airia feed supplies the signal — or that none does. The gaps are kept visible
// on purpose: a beta section that only shows the buildable widgets would make
// the competitive surface look smaller than it is.
// Explicit extension so this module is importable by the plain-Node script that
// generates docs/insights-beta-methodology.md, not just by Vite.
import { feedById } from './feeds.js'

// The five customer personas the beta dashboards serve (from the SAIG
// "what it can do for you" framing). Personas without a dashboard yet stay
// visible on the index with the feeds that would serve them, so the roadmap
// is legible rather than implied.
export const PERSONAS = [
  { id: 'executives', name: 'Executives / Board', blurb: 'Board-ready accountability, proof, and AI ROI.' },
  { id: 'security', name: 'Security & Risk', blurb: 'Drift and variance surfaced with audit evidence.' },
  { id: 'privacy', name: 'Privacy Teams', blurb: 'Attributable activity and defensible evidence.',
    nearestSignals: 'DLP Violations, Responsible AI Violations, and Data Processing feeds — all documented, none confirmed live yet.' },
  { id: 'platform', name: 'Platform & Builders', blurb: 'Least-privilege continuity; reduced key sprawl.',
    nearestSignals: 'MCP Tools / Gateways, Code Scanner, and Endpoints — the main Insights 03 (MCP Register) and 05 (Credential Register) dashboards already cover this ground.' },
  { id: 'finops', name: 'Finance / FinOps', blurb: 'Spend by identity and workflow; budget enforcement.',
    nearestSignals: 'The seven Cost & Usage rollups plus the three Budget feeds; Insight 14 (Adoption Curve) is the nearest live dashboard.' },
]

export const BETA = [
  {
    id: 'ai-discovery',
    name: 'AI App Discovery',
    persona: 'security',
    source: 'Reco · AI Discovery inventory',
    headline: 'Every AI application observed in the estate — who uses it, where it was seen, and what happened to its traffic. Click an app for its score, OWASP radar, MCP services, and findings.',
    feeds: ['shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'inventory-agents', 'inventory-external-agents', 'cloud-ai-platform',
      'dlp-violations', 'security-violations', 'responsible-ai-violations', 'mcp-tools', 'mcp-request-log'],
    widgets: [
      { reco: 'AI app inventory (name, users, last seen)', airia: 'Shadow AI Top Apps + Browser Events + Endpoint Apps', status: 'live' },
      { reco: 'Discovery method column (IdP / SaaS / extension)', airia: 'Surface chips: browser events vs endpoint agent vs OAuth grants', status: 'live' },
      { reco: 'Per-app general score + OWASP LLM Top-10 radar', airia: 'Composite of blocked-traffic share, endpoint security score, matched DLP/security violations, and OAuth grants — deductions printed on the page; radar axes filled only where a feed observes the category', status: 'partial' },
      { reco: 'Per-app findings list with DLP logs', airia: 'DLP Violations (/v1/Feed/policy-violations) filtered client-side to rows mentioning the app or its domain, plus its blocked browser events', status: 'partial' },
      { reco: 'Per-app MCP services with tool drill-in', airia: 'MCP Tools matched by name / endpoint / provider; call and failure counts from the MCP Request Log (7d)', status: 'live' },
      { reco: 'Users angle: estate by user, and users per app', airia: 'Browser events grouped by userEmail + OAuth grant userIdentifier, joined to /v1/Users for names', status: 'live' },
      { reco: 'Per-user drill-in: apps, recency, frequency, lineage graph', airia: 'Server-filtered events (/v1/ShadowAiEvents?UserIds=…) when connected; MCP/grant lineage from tool + grant matching; identity flags from /v1/Users', status: 'live' },
      { reco: 'Per-app user analytics (all-time)', airia: '/v1/ShadowAiEvents/analytics/top-app-users/{app} (verified by probe) — merged into the per-app users panel when connected, GUIDs resolved via the directory page', status: 'live' },
      { reco: 'Revoke token / block app per user', airia: 'Recorded as local overrides with a clear button. Revoke maps to POST /v1/spm/integrations/records/{id}/revoke (documented, not wired); browser/endpoint block lists have no captured endpoint', status: 'partial' },
      { reco: 'Authorization workflow (IT Approved / To Review / Sanctioned)', airia: 'No sanction-state field on any discovered-app feed; nearest is the browser policy action, and the Browser Policy lists have no endpoint yet', status: 'gap' },
      { reco: 'Business SSO not enabled', airia: 'No per-app SSO signal; /v1/ExternalIdentityProvider is tenant-level only', status: 'gap' },
    ],
  },
  {
    id: 'exec-adoption',
    name: 'Executive · AI Adoption',
    persona: 'executives',
    source: 'Reco · Executive Dashboard, Discovery view',
    headline: 'Top AI apps by user reach, agent population and the platforms hosting it, models in live traffic, and who is adopting fastest.',
    feeds: ['shadow-ai-top-apps', 'users', 'inventory-agents', 'inventory-external-agents', 'cost-agents', 'cost-users', 'gateway-monitoring', 'browser-events'],
    widgets: [
      { reco: 'Top 20 AI Apps (users, % employees)', airia: 'Shadow AI Top Apps, % against the /v1/Users directory', status: 'live' },
      { reco: 'AI Agents total + Top 20 Agentic Platforms', airia: 'AiAssets totals (registered + discovered), grouped by provider; busiest agents from the 30-day Cost by Agent rollup', status: 'live' },
      { reco: 'AI Apps / SaaS Apps trended over time', airia: 'Server-side daily series: /v1/ShadowAiEvents/analytics/usage-over-time (verified by probe) — events, unique users, and unique apps per day', status: 'live' },
      { reco: 'AI Adoption by Department', airia: 'No department field on users or cost rollups anywhere in the catalog; nearest join is per-user', status: 'gap' },
    ],
  },
  {
    id: 'exec-governance',
    name: 'Executive · Governance & Risk',
    persona: 'security',
    source: 'Reco · Executive Dashboard, Governance & Security view',
    headline: 'Identity hygiene (former accounts, inactive admins), agents behaving badly, and the policy set against its violations.',
    feeds: ['users', 'cost-agents', 'inventory-external-agents', 'constraint-rules', 'security-violations', 'dlp-violations', 'responsible-ai-violations', 'agent-constraint-enforcement'],
    widgets: [
      { reco: 'Former Employees with Access', airia: 'Deactivated accounts still in /v1/Users — Airia sees its own directory, not downstream SaaS grants', status: 'partial' },
      { reco: 'Inactive Admins', airia: '/v1/Users roles + lastLogin', status: 'live' },
      { reco: 'High Risk Agents', airia: 'Cost by Agent failure rates + agents discovered outside Airia', status: 'live' },
      { reco: 'Accounts without MFA', airia: '/v1/Users carries no MFA field; that lives in Keycloak admin, which no captured feed exposes', status: 'gap' },
      { reco: 'Compliance pass-rate by framework (CIS / HIPAA / SOC2)', airia: 'No framework mapping exists; nearest is constraint rules vs the three violation feeds', status: 'gap' },
    ],
  },
  {
    id: 'user-risk',
    name: 'Security · User Risk',
    persona: 'security',
    source: 'Discovery recommendation · the user-side angles the Reco screens imply',
    headline: 'The estate cut by identity — breadth-vs-depth quadrant, app × user intensity, deactivated accounts still moving, and a risk register whose scoring formula is printed on every row.',
    feeds: ['browser-events', 'users', 'cloud-ai-platform', 'dlp-violations', 'security-violations', 'responsible-ai-violations', 'cost-users'],
    widgets: [
      { reco: 'Identity risk ranking', airia: 'Additive points over observable signals: violations naming the user, OAuth grants, blocked events, deactivated-but-active, stale admin — each factor printed on the row', status: 'live' },
      { reco: 'Breadth vs depth (power users vs samplers)', airia: 'Apps-used × event-volume per identity from /v1/ShadowAiEvents, split at the medians', status: 'live' },
      { reco: 'App × user heatmap', airia: 'Event intensity for the busiest users against the busiest apps, both drillable', status: 'live' },
      { reco: 'Former employees still active', airia: 'isActive=false in /v1/Users joined to their browser events — auto-queued in Remediation', status: 'live' },
      { reco: 'Department / org-unit cuts', airia: 'No feed carries a department field; identity is the finest honest cut', status: 'gap' },
    ],
  },
  {
    id: 'shadow-governed',
    name: 'Security · Shadow vs Governed',
    persona: 'security',
    source: 'Discovery recommendation · the CISO percentage view the Reco authorization workflow implies',
    headline: 'One number for the board: the share of observed AI traffic that is governed — with the sanction / block / divert levers that move it, and every ungoverned app queued for remediation.',
    feeds: ['shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'cloud-ai-platform', 'gateway-monitoring', 'users'],
    widgets: [
      { reco: 'Governed vs shadow percentage', airia: 'Traffic-weighted split over the top-apps aggregation; tier rules printed in the legend (register → ≥50% enforcement → visibility → shadow)', status: 'live' },
      { reco: 'Sanction / authorization state per app', airia: 'No sanction-state field on any feed — a local register stands in, labelled as such', status: 'partial' },
      { reco: 'Block an unsanctioned app', airia: 'Browser policy block list exists in the product but has no captured endpoint — recorded locally', status: 'gap' },
      { reco: 'Divert users to a sanctioned alternative', airia: 'Mirrors the browser policy redirectMappings (same uncaptured endpoint) — local mapping with target picker', status: 'gap' },
      { reco: 'Governed backbone', airia: 'Gateway traffic (/v1/Feed/gateway/v2) — the sanctioned path AI usage should route through', status: 'live' },
      { reco: 'Governed share trended over time', airia: 'No sanction history exists anywhere — snapshot only until a real register lands in the product', status: 'gap' },
    ],
  },
  {
    id: 'privacy-exposure',
    name: 'Privacy · Data Exposure',
    persona: 'privacy',
    source: 'Discovery recommendation · the Privacy persona from the SAIG framing',
    headline: 'What left the boundary — data types, severities, outcomes (blocked / redacted / alerted), daily shape, and the identities and apps behind it, each drillable to its full record.',
    feeds: ['dlp-violations', 'security-violations', 'responsible-ai-violations', 'browser-events', 'users', 'shadow-ai-top-apps'],
    widgets: [
      { reco: 'DLP incident feed with drill-in', airia: '/v1/Feed/policy-violations (DLP bitmask), each row opening a full-record sheet with evidence links', status: 'partial' },
      { reco: 'Data-type breakdown (PII, source, credentials…)', airia: 'Read defensively from the rows (dataTypes / detectedEntities / …) — live field names unconfirmed; unclassified rows counted as unclassified', status: 'partial' },
      { reco: 'Stopped-at-source rate', airia: 'Outcome field (blocked / redacted / alerted) where rows carry one', status: 'partial' },
      { reco: 'Violations trended daily', airia: 'Timestamps across the loaded windows — days beyond the window edge read as absent, not calm', status: 'partial' },
      { reco: 'Exposure by app and by identity', airia: 'Rows matched to the observed estate by name/domain and to users by email string', status: 'live' },
    ],
  },
  {
    id: 'platform-mcp',
    name: 'Platform · MCP & Gateway',
    persona: 'platform',
    source: 'Discovery recommendation · the Platform & Builders persona from the SAIG framing',
    headline: 'The tool surface behind the agents — MCP inventory with routing state, call health from the gateway log, traffic by model, and the constraint rules governing tool use.',
    feeds: ['mcp-tools', 'mcp-request-log', 'gateway-monitoring', 'cost-tools', 'constraint-rules', 'agent-constraint-enforcement'],
    widgets: [
      { reco: 'MCP service inventory with drill-in', airia: '/v1/Tools?categories=Mcp — same detail sheet as the per-app view', status: 'live' },
      { reco: 'Access-control coverage (gateway-routed vs direct)', airia: 'routeThroughACC on each tool; direct tools auto-queued in Remediation', status: 'live' },
      { reco: 'Call health per tool', airia: 'MCP Request Log (7d window) matched to tools by name; failures highlighted', status: 'live' },
      { reco: 'Gateway traffic by model', airia: '/v1/Feed/gateway/v2 latest page grouped by requestModel', status: 'live' },
      { reco: 'Guardrail rules vs decisions', airia: 'Constraint Rules + Agent Constraint Enforcement (documented, unconfirmed live)', status: 'partial' },
    ],
  },
  {
    id: 'finops-spend',
    name: 'FinOps · Spend by Identity',
    persona: 'finops',
    source: 'Discovery recommendation · the Finance / FinOps persona from the SAIG framing',
    headline: 'Where the AI money goes — spend by person, agent, and model; budgets against limits with blocked spend visible; and the cost of executions that never succeed.',
    feeds: ['cost-users', 'cost-agents', 'cost-models', 'users', 'budget-evaluations', 'budget-spend-chart'],
    widgets: [
      { reco: 'Spend by identity', airia: 'Cost by User 30-day rollup joined to /v1/Users, drillable to the user estate', status: 'live' },
      { reco: 'Spend by agent / workflow', airia: 'Cost by Agent rollup — tenant-wide call documented, unconfirmed; 0%-success spend flagged as waste', status: 'partial' },
      { reco: 'Spend by model', airia: 'Cost by Model rollup (loaded rows summed, labelled a floor)', status: 'live' },
      { reco: 'Budget enforcement', airia: 'BudgetEvaluationFeed by-evaluation + spend-chart — spec-documented, path confirmed by probe', status: 'partial' },
      { reco: 'Chargeback / showback by department', airia: 'No department or cost-centre field anywhere in the catalog', status: 'gap' },
    ],
  },
  {
    id: 'remediation',
    name: 'Remediation Center',
    persona: 'security',
    source: 'Discovery recommendation · closes the loop the competitor\'s approve / revoke / block workflows imply',
    headline: 'Every actionable finding the feeds can derive — violations, identity hygiene, token grants, ungoverned shadow apps, failing agents, unrouted MCP tools, budget breaches — in one queue with statuses, notes, and the actions that honestly apply.',
    feeds: ['dlp-violations', 'security-violations', 'responsible-ai-violations', 'browser-events', 'users', 'cloud-ai-platform', 'cost-agents', 'mcp-tools', 'budget-evaluations', 'shadow-ai-top-apps', 'endpoint-apps'],
    widgets: [
      { reco: 'Unified findings queue', airia: 'Derived on load from seven item types across eleven feeds — never manually populated, so it cannot drift from the data', status: 'live' },
      { reco: 'Shadow AI backlog', airia: 'Ungoverned apps classified by the Shadow vs Governed rules; sanctioning, blocking, or diverting one there clears its item here', status: 'live' },
      { reco: 'Case statuses and notes', airia: 'Local annotations (open / acknowledged / in progress / resolved / dismissed) — no captured Airia feed exposes case management', status: 'partial' },
      { reco: 'Revoke token action', airia: 'Documented route POST /v1/spm/integrations/records/{id}/revoke — recorded locally, resolves the queue item, surfaces on the app and user pages', status: 'partial' },
      { reco: 'Block / sanction workflows', airia: 'Browser and endpoint block lists have no captured endpoint (the Browser Policy gap) — suggested actions are stated as process instead', status: 'gap' },
    ],
  },
]

export const betaById = (id) => BETA.find((b) => b.id === id)
export const betaByPersona = (personaId) => BETA.filter((b) => b.persona === personaId)

// Same derivation rule as the main insights: green only if every feed the
// dashboard reads is verified live; documented-but-unconfirmed feeds make it
// partial. (Widget-level gaps are shown on the page, not rolled into this.)
export function betaReadiness(entry) {
  const feeds = entry.feeds.map(feedById).filter(Boolean)
  return feeds.every((f) => f.verified === 'live') ? 'ready' : 'partial'
}
