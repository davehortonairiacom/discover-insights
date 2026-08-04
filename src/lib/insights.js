// The fifteen Discover use cases, from Airia-Discover-Insights.pptx.
//
// Each one is an audit-committee report built by joining feeds that already
// exist. `signals` keeps the deck's own signal names and maps each to the feed
// ids in feeds.js that supply it — so a report's readiness is a fact about the
// catalog, not an opinion. Where a signal has no endpoint yet the mapping says
// so rather than quietly dropping it.
//
// Naming: Airia also ships an analytics surface called Insights
// (/metrics/api/v1/Insights/aggregated/*). That is spend reporting and lives in
// the Cost & Usage feed group. This file is the audit use cases.
import { FEEDS, feedById, isLoadable } from './feeds'

export const QUESTIONS = [
  { id: 'Q1', label: 'Q1', title: 'Do we know what we have?', blurb: 'Inventory and coverage — the denominator every other number is measured against.' },
  { id: 'Q2', label: 'Q2', title: 'How exposed are we?', blurb: 'Credentials, grants, devices, prompts and code — where the estate leaks.' },
  { id: 'Q3', label: 'Q3', title: 'Are the controls working?', blurb: 'Demand, conversion and guardrails — evidence that policy changes behaviour.' },
  { id: 'Q4', label: 'Q4', title: 'Is it getting better?', blurb: 'Run-over-run movement against a pinned baseline.' },
]

// The pipeline every report runs, from slide 3. Shown once on the index page.
export const PIPELINE = [
  { step: 'Collect', text: 'Harvest raw telemetry from every connected feed' },
  { step: 'Normalize', text: 'Resolve people, devices, apps and models to one identity' },
  { step: 'Correlate', text: 'Join signals across sources to confirm behaviour' },
  { step: 'Aggregate', text: 'Score, dedupe and roll up to the metric' },
  { step: 'Report', text: 'KPI, trend and action with an exit criterion' },
]

// The join keys that make correlation possible (slide 3).
export const JOIN_KEYS = [
  { key: 'Person', how: 'username ↔ email local-part' },
  { key: 'Device', how: 'deviceId, exact' },
  { key: 'App / Service', how: 'domain ↔ policy list, fuzzy name' },
  { key: 'Credential', how: 'combined register' },
  { key: 'Repo / Finding', how: 'fingerprint across scans' },
  { key: 'Asset / Model', how: 'directory id, canonical name' },
  { key: 'Time', how: 'unified timeline, all feeds' },
]

export const INSIGHTS = [
  // ---------------- Q1 · Do we know what we have? ----------------
  {
    id: 'coverage-confidence', num: '01', question: 'Q1',
    name: 'Shadow AI Coverage Confidence',
    headline: 'How much of the estate can we actually see, and where are we blind',
    dashboard: '/insights/coverage-confidence/dashboard',
    stat: { value: '7/7', caption: 'cloud connectors active · 6/9 devices enforced · browser pilot ~3 users' },
    signals: [
      { label: 'SPM Connections', feeds: ['spm-connections'] },
      { label: 'Endpoint Agent', feeds: ['endpoint'] },
      { label: 'Browser Ext', feeds: ['browser-events'] },
      { label: 'Claude Telemetry', feeds: ['claude-monitoring'] },
    ],
    report: [
      'Per-surface coverage meters: devices reporting, browser users observed, telemetry sessions, gateway health',
      'Connector strip with three honest states: Active, Pilot, Gap',
      'Framing note for every other report: risk numbers are floor values while coverage is partial',
    ],
    method: [
      { step: 'Collect', text: 'Poll connector status plus per-surface observed counts: devices reporting in, distinct browser users, telemetry sessions, gateway endpoint availability.' },
      { step: 'Detect', text: 'Surfaces where the known denominator exceeds what reports in; connectors erroring or stale (for example a 524 on the gateway rollup).' },
      { step: 'Normalize', text: 'Fix a denominator per surface (fleet size, licensed users), classify each connector Active / Pilot / Gap, and express coverage as observed over denominator.' },
    ],
  },
  {
    id: 'governance-funnel', num: '02', question: 'Q1',
    name: 'AI Estate Governance Funnel',
    headline: 'Discovered, securable, secured: the gap the programme exists to close',
    stat: { value: '154 › 137 › 9', caption: 'discovered › securable › secured (6%) · Databricks alone holds 106 assets' },
    signals: [
      { label: 'SPM Directory', feeds: ['connected-ai-apps'] },
      { label: 'Security Stats', feeds: ['security-inventory'] },
      { label: 'SPM Connections', feeds: ['spm-connections'] },
    ],
    report: [
      'Funnel from discovered assets to securable to actually secured, with the % secured as the headline KPI',
      'Same funnel cut by platform, so the platform dragging the ratio is obvious',
      'Trajectory line once the scorecard has more than one run',
    ],
    method: [
      { step: 'Collect', text: 'Pull the agent directory (name, provider, status, models) and the security stats rollup on every run.' },
      { step: 'Detect', text: 'Assets in NotSecured or posture-only status; providers whose secured ratio lags the estate average.' },
      { step: 'Normalize', text: 'One asset identity per directory id, a strict status trichotomy (secured / posture-only / not secured), grouped by provider joined to its discovery connector.' },
    ],
    note: 'The rollup behind “Security Stats” is GET /v1/Security/stats, which Discovery has not wired as a feed — the Security Inventory feed is the row-level version of the same data.',
  },
  {
    id: 'mcp-register', num: '03', question: 'Q1',
    name: 'Shadow MCP Server Register',
    headline: 'The new supply chain: MCP servers appearing on devices and in code',
    dashboard: '/insights/mcp-register/dashboard',
    stat: { value: '67 + 37', caption: 'MCP servers on 9 devices, plus 37 McpServer findings in code' },
    signals: [
      { label: 'Endpoint Agent', feeds: ['endpoint'] },
      { label: 'Code Scanner', feeds: ['code-scanner'] },
      { label: 'MCP registry & gateway', feeds: ['mcp-tools', 'mcp-gateways', 'mcp-request-log'] },
    ],
    report: [
      'One register of MCP servers seen anywhere, mapped to devices, users and repos',
      'Servers outside the sanctioned list, and devices hoarding unusual counts',
      'Which servers route through the gateway versus talk direct',
    ],
    method: [
      { step: 'Collect', text: 'Per-device MCP server configs from the endpoint agent; McpServer findings with file paths from repository scans.' },
      { step: 'Detect', text: 'Servers absent from the sanctioned allow-list; outlier devices (one device holds 16); in-code servers with no runtime counterpart.' },
      { step: 'Normalize', text: 'Canonical server identity from name plus config path, merge endpoint and code sightings into one register, count unique servers rather than sightings.' },
    ],
    note: 'The “routes through the gateway versus talks direct” half is answerable now: MCP Tools carries routeThroughACC per server, MCP Gateways lists what each gateway allows, and MCP Request Log shows which ones actually carried traffic.',
  },
  {
    id: 'model-deprecation', num: '04', question: 'Q1',
    name: 'Model Deprecation Exposure',
    headline: 'Which models the estate depends on, and which are being switched off',
    dashboard: '/insights/model-deprecation/dashboard',
    stat: { value: '405', caption: 'models referenced across directory assets, gateway traffic and 104 in-code model references' },
    signals: [
      { label: 'SPM Directory', feeds: ['inventory-models', 'connected-ai-apps'] },
      { label: 'Gateway Usage', feeds: ['gateway-monitoring', 'cost-models'] },
      { label: 'Code Scanner', feeds: ['code-scanner'] },
    ],
    report: [
      'Model inventory ranked by how many assets and repos depend on each model',
      'Deprecated and end-of-life models with owners and a migration burn-down',
      'The dashboard deprecation banner, backed by real dependency counts',
    ],
    method: [
      { step: 'Collect', text: 'modelNames per directory asset, per-request model and token counts from the gateway, ModelReference findings from code scans.' },
      { step: 'Detect', text: 'Models on provider deprecation lists; model strings hard-coded in repos that will break silently on cut-off day.' },
      { step: 'Normalize', text: 'Canonicalize model names and versions across all three surfaces, weight each model by gateway token volume, map to dependent assets and owners.' },
    ],
    note: 'Gateway weighting is now direct: Cost by Model gives per-model executions, tokens and spend for the window, and GET /v1/Feed/gateway/v2/models returns the distinct model strings actually seen in traffic.',
  },

  // ---------------- Q2 · How exposed are we? ----------------
  {
    id: 'credential-register', num: '05', question: 'Q2',
    name: 'AI Credential Exposure Register',
    headline: 'Every exposed AI key in one register, with age, and a burn-down to zero',
    dashboard: '/insights/credential-register/dashboard',
    stat: { value: '42', caption: 'exposed AI keys: 13 on workstations + 29 in code, oldest open since Jun 10' },
    signals: [
      { label: 'Endpoint Agent', feeds: ['endpoint'] },
      { label: 'Code Scanner', feeds: ['code-scanner'] },
    ],
    report: [
      'Combined register of plaintext keys on workstations and secrets in repositories',
      'Age of every exposure, because a key open since June is a different conversation',
      'Rotation burn-down the C-suite can watch go to zero',
    ],
    method: [
      { step: 'Collect', text: 'plaintextSecretCount and config paths from device inventory; Secret findings with file path, severity and fingerprint from every scan.' },
      { step: 'Detect', text: 'Keys that survive scan-over-scan (the fingerprint reappears); keys sitting on devices with no policy applied.' },
      { step: 'Normalize', text: 'One register across both surfaces; the finding fingerprint dedupes the same secret across scans so age is measurable; rotation is proven by fingerprint disappearance, not ticket closure.' },
    ],
    note: 'Fingerprint-level findings sit one drill below the Code Scanner feed: /v1/CodeScanner/executions/{executionId}/findings. Discovery drills repositories → scan runs today; the findings level is not wired yet.',
  },
  {
    id: 'oauth-blast-radius', num: '06', question: 'Q2',
    name: 'AI OAuth Blast Radius',
    headline: 'AI apps your users have granted into corporate mail and files',
    stat: { value: '2 of 10', caption: 'grants flagged as AI services; one holds Mail.Send + file scopes' },
    signals: [
      { label: 'Entra ID / M365', feeds: ['cloud-ai-platform'] },
      { label: 'SPM Integrations', feeds: ['connected-ai-apps', 'spm-connections'] },
    ],
    report: [
      'AI-flagged OAuth grants with the human who consented and the app behind them',
      'Scope severity: a grant holding Mail.Send plus file scopes is a standing exfiltration path',
      'Aging of unreviewed grants until each is sanctioned or revoked',
    ],
    method: [
      { step: 'Collect', text: 'Workspace integration records: appName, userIdentifier, scopes, AI classification with confidence and detection reasons.' },
      { step: 'Detect', text: 'isAIService above a confidence threshold; high-risk scopes (mail send, files, directory); grants nobody has dispositioned.' },
      { step: 'Normalize', text: 'Map raw OAuth scopes to a data-class taxonomy (mail / files / identity), join the grantee to a person, age every grant from discovery, track disposition state.' },
    ],
    note: 'Revocation is an API call away: POST /v1/spm/integrations/records/{id}/revoke. Discovery is read-only and does not expose it.',
  },
  {
    id: 'ungoverned-devices', num: '07', question: 'Q2',
    name: 'Ungoverned Device Watchlist',
    headline: 'Workstations holding AI tooling and secrets where no control applies',
    dashboard: '/insights/ungoverned-devices/dashboard',
    stat: { value: '1 device', caption: '10 plaintext keys + 16 MCP servers, no policy, unseen since Jun 20' },
    signals: [
      { label: 'Endpoint Agent', feeds: ['endpoint', 'endpoint-apps'] },
    ],
    report: [
      'Devices ranked by risk where policy is absent: keys held, MCP servers, AI apps installed',
      'Staleness called out: a risky device unseen for weeks is the worst kind of unknown',
      'The enrolment queue: exactly which devices need the agent policy next',
    ],
    method: [
      { step: 'Collect', text: 'Full device inventory: installed AI apps, MCP count, secret count, policyMode, MDM state, lastSeen.' },
      { step: 'Detect', text: 'policyMode off or monitor combined with high secret and MCP counts; no MDM; lastSeen beyond the staleness threshold.' },
      { step: 'Normalize', text: 'Composite device risk score from secrets, MCP count, policy and MDM state; recency bands on lastSeen; deviceId joins to the reconcile log to prove when governance lands.' },
    ],
    note: 'Single-feed report — every field it needs (mcpCount, plaintextSecretCount, mdmManaged, lastSeen) is already on the Endpoints table.',
  },
  {
    id: 'prompt-exposure', num: '08', question: 'Q2',
    name: 'Prompt-Level Data Exposure',
    headline: 'What actually leaves the business inside prompts, by data class',
    stat: { value: '82', caption: 'prompt bodies captured in 7 days · 31,157 guardrail violation events all-time' },
    signals: [
      { label: 'Browser Ext', feeds: ['browser-events'] },
      { label: 'Guardrail Engine', feeds: ['dlp-violations', 'security-violations', 'responsible-ai-violations'] },
    ],
    report: [
      'Share of captured prompts containing sensitive classes: PII, credentials, source, client data',
      'Top violation types over time and the services they flow to',
      'Repeat patterns that justify a policy change rather than a quiet word',
    ],
    method: [
      { step: 'Collect', text: 'Captured request bodies where policy enables capture; guardrail violation events with type, score and pipeline.' },
      { step: 'Detect', text: 'Sensitive data classes inside prompt text; per-user and per-domain repetition; spikes in any single violation class.' },
      { step: 'Normalize', text: 'Classify every body against one violation taxonomy, aggregate to rates per data class, and redact bodies in reporting: executives see counts and classes, never content.' },
    ],
    note: 'This report reads prompt bodies. Redaction is not a nicety here — the deck is explicit that executives see counts and classes, never content.',
  },
  {
    id: 'code-to-cloud-sprawl', num: '09', question: 'Q2',
    name: 'Code-to-Cloud AI Sprawl',
    headline: 'AI shipping in software before governance has ever seen it',
    stat: { value: '1,067', caption: 'code findings: 166 frameworks · 104 model refs · 85 agent patterns · 72 providers' },
    signals: [
      { label: 'Code Scanner', feeds: ['code-scanner'] },
      { label: 'SPM Directory', feeds: ['connected-ai-apps', 'security-inventory'] },
    ],
    report: [
      'AI frameworks, providers and agents declared in code with no matching governed asset',
      'Net-new integrations per scan: the sprawl rate, not just the stock',
      'A pre-deployment queue for the AppSec and platform teams',
    ],
    method: [
      { step: 'Collect', text: 'Repository scan findings by type: Framework, Provider, ModelReference, ApiEndpoint, Agent, ToolIntegration.' },
      { step: 'Detect', text: 'Code-declared integrations with no fuzzy match in the SPM directory; findings first seen in the latest scan.' },
      { step: 'Normalize', text: 'Extract a provider + model pair per finding, match against directory assets, treat the unmatched set as pre-deployment shadow, use fingerprints for the scan-over-scan trend.' },
    ],
  },
  {
    id: 'person-risk-profile', num: '10', question: 'Q2',
    name: 'Per-Person AI Risk Profile',
    headline: 'Who concentrates risk across surfaces, framed for enablement not blame',
    stat: { value: '1 person', caption: 'holds a plaintext key on-device and an AI OAuth grant into M365' },
    signals: [
      { label: 'Endpoint Agent', feeds: ['endpoint'] },
      { label: 'Browser Ext', feeds: ['browser-events'] },
      { label: 'Entra ID / M365', feeds: ['cloud-ai-platform'] },
      { label: 'Claude Telemetry', feeds: ['claude-monitoring'] },
      { label: 'Directory', feeds: ['users', 'cost-users'] },
    ],
    report: [
      'People appearing on multiple risk surfaces at once: keys held, grants consented, ungoverned usage',
      'A short list for training, sanctioned-tool onboarding and access review',
      'Trend per person after each intervention',
    ],
    method: [
      { step: 'Collect', text: 'userName from endpoints, userEmail from browser and telemetry, userIdentifier from OAuth records.' },
      { step: 'Detect', text: 'The same human surfacing in two or more risk feeds; individuals with outlier volumes on any single surface.' },
      { step: 'Normalize', text: 'Identity resolution joins username to email local-part into one person entity; composite score with capped per-surface weights so a single feed cannot dominate the ranking.' },
    ],
    note: 'The Users feed is the resolution table the deck’s “username ↔ email local-part” join needs; Cost by User adds sanctioned-usage volume per person, keyed on userId.',
  },

  // ---------------- Q3 · Are the controls working? ----------------
  {
    id: 'unmet-demand', num: '11', question: 'Q3',
    name: 'Unmet AI Demand',
    headline: 'Where users keep hitting walls: the sanctioning roadmap written by demand',
    stat: { value: '22 in a day', caption: 'x.ai events, monitor-only · openclaw.ai attempted 9 times after blocking' },
    signals: [
      { label: 'Browser Ext', feeds: ['browser-events', 'shadow-ai-top-apps'] },
      { label: 'Browser Policy', feeds: ['browser-policy'] },
    ],
    report: [
      'Blocked domains still being attempted: demand the current catalogue does not meet',
      'Monitor-only domains with usage bursts that deserve a classification decision',
      'A ranked queue of block / warn / redirect decisions with the evidence attached',
    ],
    method: [
      { step: 'Collect', text: 'Browser events with domain, user and action taken; the policy domain lists (block, warn, monitor, redirect).' },
      { step: 'Detect', text: 'Repeat attempts against blocked domains; bursts on monitored domains with no classification; brand-new domains in the event stream.' },
      { step: 'Normalize', text: 'Canonicalize event domains against the policy lists, label every event with its policy outcome, flag bursts against a trailing window, count unique users per domain.' },
    ],
  },
  {
    id: 'redirect-conversion', num: '12', question: 'Q3',
    name: 'Sanctioned Alternative Conversion',
    headline: 'Do redirects convert usage to the safe path, or just move it',
    stat: { value: '2 routes', caption: 'deepseek.com and gemini redirect to the sanctioned assistant · 4 redirects fired this week' },
    signals: [
      { label: 'Browser Policy', feeds: ['browser-policy'] },
      { label: 'Browser Ext', feeds: ['browser-events'] },
      { label: 'Agent Executions', feeds: ['agent-executions'] },
    ],
    report: [
      'Redirect volume against sanctioned assistant usage growth, on one timeline',
      'Conversion rate: redirected users who genuinely adopt the sanctioned alternative',
      'Leakback: users who bounce off the redirect to another ungoverned service',
    ],
    method: [
      { step: 'Collect', text: 'redirectMappings from policy, redirect actions from browser events, execution volume of the sanctioned pipelines.' },
      { step: 'Detect', text: 'Redirected users who later appear in sanctioned executions; users who instead resurface on other ungoverned domains.' },
      { step: 'Normalize', text: 'Map each redirect target to its pipeline id, time-align the two series, and define conversion as a sanctioned session within a window of the redirect.' },
    ],
  },
  {
    id: 'guardrail-effectiveness', num: '13', question: 'Q3',
    name: 'Guardrail Effectiveness',
    headline: 'Proof the controls fire: violations, blocked tool calls, rates that trend',
    stat: { value: '188 / 166', caption: 'tool calls blocked / audited · 31,157 guardrail violations logged all-time' },
    signals: [
      { label: 'Guardrail Engine', feeds: ['security-violations', 'dlp-violations', 'responsible-ai-violations'] },
      { label: 'Tool Constraints', feeds: ['agent-constraint-enforcement', 'constraint-rules'] },
      { label: 'Agent Executions', feeds: ['agent-executions', 'cost-agents'] },
    ],
    report: [
      'Violations by type over time across DLP, responsible-AI and security engines',
      'Blocked versus audited tool calls, and which constraints should graduate to enforce',
      'Rates per 1,000 executions, so growth in usage never masquerades as growth in risk',
    ],
    method: [
      { step: 'Collect', text: 'The policy-violation feed with type, score and pipeline; constraint actions with policy name; pipeline execution volume.' },
      { step: 'Detect', text: 'Rising violation classes, constraints stuck in audit mode, pipelines generating disproportionate violations for their volume.' },
      { step: 'Normalize', text: 'One violation taxonomy across the three engines, retry deduplication, everything expressed as a rate against execution volume.' },
    ],
    note: 'The “per 1,000 executions” denominator is the point of this report. Cost by Agent supplies it directly — totalExecutions per agent for the window, without paging the raw execution feed.',
  },

  // ---------------- Q4 · Is it getting better? ----------------
  {
    id: 'adoption-curve', num: '14', question: 'Q4',
    name: 'Enforcement Adoption Curve',
    headline: 'Remediation actually happening: the burn-up the audit committee screenshots',
    dashboard: '/insights/adoption-curve/dashboard',
    stat: { value: '48 / 48', caption: 'rewrites applied Jun 19 to Jul 28, 100% success · Claude Code routed on 6 of 9 devices' },
    signals: [
      { label: 'Reconcile Actions', feeds: ['endpoint-actions'] },
      { label: 'Endpoint Agent', feeds: ['endpoint'] },
    ],
    report: [
      'Cumulative config rewrites over time, with the applied success rate alongside',
      'Fleet enforcement: share of devices under enforce policy, and gateway routing per app',
      'Devices going quiet: enrolled but showing no recent enforcement activity',
    ],
    method: [
      { step: 'Collect', text: 'Every configuration action the agent performed: timestamp, deviceId, action, config path, before / after, applied flag.' },
      { step: 'Detect', text: 'Failed or reverted rewrites, devices with no recent actions, AI apps still not routed through the gateway.' },
      { step: 'Normalize', text: 'Dedupe by device, path and action, bucket daily into a cumulative series, and compute adoption as enforced devices over fleet.' },
    ],
  },
  {
    id: 'delta-scorecard', num: '15', question: 'Q4',
    name: 'Posture Delta Scorecard',
    headline: 'The run-over-run answer to the only question that matters: is it getting better',
    stat: { value: 'Δ vs baseline', caption: 'credentials 42 › n · secured 9 › n · coverage 3 › n users' },
    allFeeds: true,
    signals: [
      { label: 'All Feeds', feeds: [] },
      { label: 'Audit Log', feeds: ['audit-log'] },
    ],
    report: [
      'Every KPI carries a delta chip against the pinned baseline run',
      'The action queue re-scores itself: each exit criterion is measured, met or missed',
      'Verdict chips per surface: Improving, Flat, Not started, derived from data, never hand-set',
    ],
    method: [
      { step: 'Collect', text: 'Each run harvests every feed into one aggregate JSON; the audit log dates who changed which policy and when.' },
      { step: 'Detect', text: 'Metrics that moved against baseline, exit criteria met or missed, control milestones that line up with the deltas.' },
      { step: 'Normalize', text: 'A fixed metric schema per run makes the diff pure arithmetic; the baseline stays pinned; verdicts derive mechanically from delta direction and are deliberately allowed to stay red.' },
    ],
    note: 'This is the one report that needs Run all feeds rather than any single endpoint — the harvest is the input. Discovery runs the harvest but does not yet persist a baseline to diff against, so the deltas are not computed here.',
  },
]

export const insightById = (id) => INSIGHTS.find((i) => i.id === id)
export const insightsByQuestion = (q) => INSIGHTS.filter((i) => i.question === q)

// Every distinct feed an insight depends on, in signal order, de-duplicated.
// The scorecard depends on the whole catalog, hence the allFeeds escape hatch.
export function insightFeeds(insight) {
  if (!insight) return []
  if (insight.allFeeds) return FEEDS.filter(isLoadable)
  const seen = new Set()
  const out = []
  for (const s of insight.signals) {
    for (const id of s.feeds) {
      if (seen.has(id)) continue
      seen.add(id)
      const f = feedById(id)
      if (f) out.push(f)
    }
  }
  return out
}

// Readiness is a fact about the catalog, not a judgement: it counts how many of
// the feeds this report needs can actually be called today.
export const READINESS = {
  ready: { label: 'Ready', tone: 'ok', blurb: 'Every signal maps to a verified live endpoint.' },
  partial: { label: 'Partial', tone: 'warn', blurb: 'Every signal has a path, but some are documented rather than confirmed.' },
  gap: { label: 'Blocked', tone: 'bad', blurb: 'At least one signal has no endpoint yet.' },
}

export function readiness(insight) {
  const feeds = insightFeeds(insight)
  const missing = feeds.filter((f) => !isLoadable(f))
  const documented = feeds.filter((f) => f.verified === 'documented')
  const live = feeds.filter((f) => f.verified === 'live')
  const state = missing.length ? 'gap' : documented.length ? 'partial' : 'ready'
  return { state, feeds, missing, documented, live, ...READINESS[state] }
}
