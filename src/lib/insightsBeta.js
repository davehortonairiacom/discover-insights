// Insights Beta — dashboards derived from a competitor's screens (Reco,
// demo.us.reco.ai), rebuilt on the Airia feeds this app already catalogs.
//
// Each entry records WHICH Reco screen it mirrors and, widget by widget, which
// Airia feed supplies the signal — or that none does. The gaps are kept visible
// on purpose: a beta section that only shows the buildable widgets would make
// the competitive surface look smaller than it is.
import { feedById } from './feeds'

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
      { reco: 'AI Apps / SaaS Apps trended over time', airia: 'Only the latest event page is fetched — a real trend needs the pagination walk Discovery deliberately does not do', status: 'partial' },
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
