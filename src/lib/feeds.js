// Airia feed catalog.
//
// Sources of truth:
//   • demo.airia.ai.har        — endpoints I called successfully (verified: 'live')
//   • joerosaairia/se-skills   — docs/platform/feeds-guide.md, docs/api/jwt-auth.md
//                                (verified: 'documented' — right path, fields unconfirmed)
//
// Feeds with verified:'documented' have no `columns`; the table derives them from
// the first row returned, so they render as soon as a valid token is present.
//
// Pagination is NOT consistent across Airia — /v1/Feed/pipelines uses
// pageNumber/pageSize, /v1/Feed/policy-violations uses limit/offset, and
// /v1/AiAssets capitalises PageNumber/PageSize. Each feed carries its own `query`.
//
// Two feed fields exist for the awkward cases:
//   • host  — a function of the base URL, for feeds served by a sibling host
//             (the MCP gateway lives on {tenant}.mcp-gateway.airia.ai)
//   • query — may be a function, for feeds that need a window ending "now"

export const GROUPS = ['Activity', 'Security Events', 'Analytics', 'Cost & Usage', 'Inventory', 'Endpoint', 'Discover', 'Platform', 'System']

// The MCP gateway is its own service host beside the API host: demo.api.airia.ai
// and demo.mcp-gateway.airia.ai are siblings under the tenant label. Rebuild the
// hostname from tenant + registrable domain rather than substituting '.api.',
// which would silently no-op — and quietly hit the wrong host — on a base URL
// that doesn't carry that label.
const MCP_GATEWAY = (base) => {
  try {
    const url = new URL(base)
    const parts = url.hostname.split('.')
    if (parts.length < 3) return base
    url.hostname = [parts[0], 'mcp-gateway', ...parts.slice(-2)].join('.')
    return url.origin
  } catch {
    return base
  }
}

// The metrics service requires an explicit window. Default to the last 30 days,
// which is what Airia's own Insights page asks for.
const lastDays = (n) => () => {
  const end = new Date()
  return {
    Interval: 'Default',
    StartDate: new Date(end.getTime() - n * 86400000).toISOString(),
    EndDate: end.toISOString(),
  }
}

// The seven /metrics/api/v1/Insights/aggregated/* rollups are one endpoint family:
// same envelope (data.items), same window, different grouping dimension.
const costFeed = (id, slug, name, description, sortBy, columns, extra = {}) => ({
  id, name, group: 'Cost & Usage', origin: 'Metrics', description,
  verified: 'live', method: 'GET', path: `/metrics/api/v1/Insights/aggregated/${slug}`,
  query: () => ({ ...lastDays(30)(), PageNumber: 1, PageSize: 50, SortBy: sortBy, SortDirection: 'Desc' }),
  recordsPath: 'data.items', columns,
  note: `Tenant-wide totals for the same window: GET /metrics/api/v1/Insights/aggregated/${slug}/totals. The window defaults to the last 30 days; the earliest event on the tenant is at /metrics/api/v1/Insights/aggregated/oldest-event-date.`,
  ...extra,
})

const COST_COLS = [
  { key: 'totalExecutions', label: 'Executions', type: 'number' },
  { key: 'successRate', label: 'Success %', type: 'number' },
  { key: 'failureCount', label: 'Failures', type: 'number' },
  { key: 'totalCost', label: 'Cost', type: 'cost' },
  { key: 'avgCost', label: 'Avg cost', type: 'cost' },
  { key: 'totalInputTokens', label: 'Input tokens', type: 'number' },
  { key: 'totalOutputTokens', label: 'Output tokens', type: 'number' },
]

// Security Violations, DLP Violations and Responsible AI Violations are three
// views of ONE endpoint, separated by a bitmask. 7816 = all violation types.
const POLICY_VIOLATIONS = '/v1/Feed/policy-violations'
const violationFeed = (id, name, description) => ({
  id, name, group: 'Security Events', description, verified: 'documented',
  method: 'GET', path: POLICY_VIOLATIONS,
  query: { descending: true, limit: 50, offset: 0, violationItemTypeFlags: 7816 },
  recordsPath: '', origin: 'Security',
  sharesEndpointWith: ['security-violations', 'dlp-violations', 'responsible-ai-violations'],
  note: 'Shares /v1/Feed/policy-violations with the other two violation feeds; violationItemTypeFlags is a bitmask (7816 = all types).',
})

export const FEEDS = [
  // ===================== Activity (Studio feeds) =====================
  { id: 'agent-executions', name: 'Agent Executions', group: 'Activity', origin: 'Studio',
    description: 'Every pipeline run — source, model, status, tokens, response time.',
    verified: 'documented', method: 'GET', path: '/v1/Feed/pipelines',
    query: { pageNumber: 1, pageSize: 50, sortBy: 'createdAt', sortDirection: 'DESC' },
    recordsPath: 'items',
    drill: { label: 'Execution trace', path: '/v1/Feed/pipelines/{id}', rowKey: 'id' },
    note: 'Row detail returns the full step trace, tool call request/response bodies, and per-step token counts. Related: /v1/PipelineExecutionLogs, /v1/StepExecution/{stepId}, and /v1/PipelineExecutionMetrics/* for count, latency, and error-rate rollups.' },

  { id: 'conversations', name: 'Conversations', group: 'Activity', origin: 'Studio',
    description: 'Admin view of every user conversation — messages, violations, tokens, cost.',
    verified: 'documented', method: 'GET', path: '/v1/Conversations/feed',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'createdAt', SortDirection: 'DESC' }, recordsPath: 'items',
    drill: { label: 'Conversation', path: '/v1/Conversations/{id}', rowKey: 'conversationId' },
    note: 'Admin-only. swagger.yaml spells this /v1/Conversations/feed (capital C) and uses PascalCase paging, unlike the feeds guide.' },

  { id: 'my-conversations', name: 'My Conversations', group: 'Activity', origin: 'Studio',
    description: 'Conversation threads for the signed-in user.',
    verified: 'live', method: 'GET', path: '/v2/Users/{userId}/Conversations/summaries',
    query: { pageSize: 50, pageNumber: 1, search: '', includeTotalCount: true },
    recordsPath: 'items', needsUserId: true,
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'lastExecutionStatus', label: 'Status', type: 'status' },
      { key: 'createdAt', label: 'Created', type: 'date' },
      { key: 'updatedAt', label: 'Updated', type: 'date' },
    ] },

  { id: 'data-ingestion', name: 'Data Ingestion', group: 'Activity', origin: 'Studio',
    description: 'Per-file processing status into vector stores — chunked, embedded, indexed, or failed.',
    verified: 'documented', method: 'GET', path: '/datastore/v1/file_ingestion_logs', recordsPath: '' },

  { id: 'data-processing', name: 'Data Processing', group: 'Activity', origin: 'Studio',
    description: 'Vector search executions — query, embeddings, database provider, and cost per run.',
    verified: 'live', method: 'GET', path: '/api/marketplace/v1/DataVectorSearchExecutions',
    query: { pageNumber: 1, pageSize: 50, sortBy: 'createdAt', sortDirection: 'DESC' },
    recordsPath: 'items',
    columns: [
      { key: 'createdAt', label: 'Timestamp', type: 'date' },
      { key: 'pipelineName', label: 'Agent' },
      { key: 'projectName', label: 'Project' },
      { key: 'executionSourceType', label: 'Source', type: 'status' },
      { key: 'inputType', label: 'Input' },
      { key: 'databaseProvider', label: 'Vector DB' },
      { key: 'embeddingProvider', label: 'Embeddings' },
      { key: 'totalEmbeddingTokensUsed', label: 'Embed tokens', type: 'number' },
      { key: 'vectorSearchResponseResultsCount', label: 'Results', type: 'number' },
      { key: 'duration', label: 'Duration' },
    ],
    note: 'Response carries a totalCount (62,553 on the demo tenant) alongside a 50-row page — paging is server-side via pageNumber/pageSize. Cost fields (databaseReadUnits, balanceUsed) were null on every sampled row.' },

  { id: 'token-consumption', name: 'Token Consumption', group: 'Activity', origin: 'Studio',
    description: 'Every AI operation with its model, token counts, and dollar cost.',
    verified: 'live', method: 'GET', path: '/api/marketplace/v1/AIOperationExecutions',
    query: { descending: true, limit: 50, offset: 0 }, recordsPath: 'items',
    columns: [
      { key: 'executionDateTime', label: 'Timestamp', type: 'date' },
      { key: 'modelName', label: 'Model' },
      { key: 'providerType', label: 'Provider' },
      { key: 'executionSourceType', label: 'Source', type: 'status' },
      { key: 'pipelineName', label: 'Agent' },
      { key: 'projectName', label: 'Project' },
      { key: 'userEmail', label: 'User' },
      { key: 'totalTokenCountConsumed', label: 'Tokens', type: 'number' },
      { key: 'cachedInputTokenCountConsumed', label: 'Cached in', type: 'number' },
      { key: 'totalTokenAmountConsumed', label: 'Cost', type: 'cost' },
    ],
    note: 'Row-level cost ledger — 521,886 rows on the demo tenant. Amount fields arrive as decimal *strings*; count fields are integers. Paging is limit/offset, not pageNumber/pageSize. The Cost & Usage feeds are the pre-aggregated version of this same data.' },

  // ===================== Security Events =====================
  violationFeed('security-violations', 'Security Violations', 'Prompt-injection and jailbreak guardrail hits.'),
  violationFeed('dlp-violations', 'DLP Violations', 'Data-loss prevention hits — blocked, redacted, or audited.'),
  violationFeed('responsible-ai-violations', 'Responsible AI Violations', 'Responsible-AI guardrail trips on input, output, or both.'),

  { id: 'agent-constraint-enforcement', name: 'Agent Constraint Enforcement', group: 'Security Events', origin: 'Security',
    description: 'Tool-usage constraint decisions — blocked, audited, allowed.',
    verified: 'documented', method: 'GET', path: '/v1/Feed/agent-constraints',
    query: { offset: 0, limit: 50, descending: true, sortBy: 'timestamp' }, recordsPath: '',
    note: 'Summary totals: GET /v1/Feed/tool-usage-stats. The `details` field comes back as a JSON *string* — parse before use.' },

  { id: 'browser-events', name: 'Browser Events', group: 'Security Events', origin: 'Security',
    description: 'Shadow-AI activity captured by the browser extension.',
    verified: 'live', method: 'GET', path: '/v1/ShadowAiEvents',
    query: { pageNumber: 1, pageSize: 50, descending: true, sortBy: 'timestamp' },
    recordsPath: 'events',
    columns: [
      { key: 'timestamp', label: 'Timestamp', type: 'date' },
      { key: 'userEmail', label: 'User' },
      { key: 'sourceApplication', label: 'Application' },
      { key: 'domain', label: 'Domain' },
      { key: 'actionTaken', label: 'Action', type: 'status' },
      { key: 'httpMethod', label: 'Method' },
      { key: 'statusCode', label: 'Status code', type: 'number' },
      { key: 'browserType', label: 'Browser' },
    ],
    drill: { label: 'Event detail', path: '/v1/ShadowAiEvents/{id}', rowKey: 'id' },
    note: 'Same path returns `apps` instead of `events` from its analytics route — see “Shadow AI Top Apps”.' },

  { id: 'shadow-ai-top-apps', name: 'Shadow AI Top Apps', group: 'Security Events', origin: 'Security',
    description: 'Browser events aggregated by application.',
    verified: 'live', method: 'GET', path: '/v1/ShadowAiEvents/analytics/top-apps',
    query: { limit: 20, page: 1, pageSize: 20 }, recordsPath: 'apps',
    columns: [
      { key: 'sourceApplication', label: 'Application' },
      { key: 'uniqueUserCount', label: 'Unique users', type: 'number' },
      { key: 'eventCount', label: 'Events', type: 'number' },
    ] },

  { id: 'browser-policy', name: 'Browser Policy', group: 'Security Events', origin: 'Security',
    description: 'The domain lists behind the browser extension — block, warn, monitor, redirect.',
    verified: false,
    note: 'The policy configuration, as distinct from the events it produces. No endpoint captured yet — needs a HAR of the browser policy page in Airia. Two insights depend on it: Unmet AI Demand needs the block list to tell a blocked retry from ordinary traffic, and Sanctioned Alternative Conversion needs redirectMappings to know what each redirect points at.' },

  { id: 'connected-ai-apps', name: 'Connected AI App Discovery', group: 'Security Events', origin: 'Security',
    description: 'External AI apps granted OAuth access to corporate data — the highest-risk shadow-AI pattern.',
    verified: 'documented', method: 'GET', path: '/v1/spm/agents/directory',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'name', SortDirection: 'ASC' }, recordsPath: 'items',
    drill: { label: 'Agent components', path: '/v1/spm/agents/{id}/components', rowKey: 'id', recordsPath: '' },
    note: 'Grant/scope changes are in the Cloud AI Platform feed; a grant can be revoked via /v1/spm/integrations/records/{id}/revoke.' },

  // ===================== Analytics / Monitoring =====================
  { id: 'gateway-configuration', name: 'Gateway Configuration', group: 'Analytics', origin: 'Monitoring',
    description: 'Gateway configurations, routing rules, and provider setup.',
    verified: 'live', method: 'GET', path: '/v1/GatewayConfiguration',
    query: { PageNumber: 1, PageSize: 50 }, recordsPath: 'items',
    columns: [
      { key: 'name', label: 'Configuration' },
      { key: 'description', label: 'Description' },
      { key: 'enabled', label: 'Enabled', type: 'bool' },
      { key: 'lastUpdated', label: 'Last updated', type: 'date' },
    ] },

  { id: 'gateway-monitoring', name: 'Gateway Monitoring', group: 'Analytics', origin: 'Monitoring',
    description: 'Per-request gateway traffic — model, status, tokens, cost, client, country.',
    verified: 'live', method: 'GET', path: '/v1/Feed/gateway/v2',
    query: { pageNumber: 1, pageSize: 50, sortBy: 'createdAt', sortDirection: 'DESC' },
    recordsPath: 'items',
    columns: [
      { key: 'createdAt', label: 'Timestamp', type: 'date' },
      { key: 'gatewayName', label: 'Gateway' },
      { key: 'requestModel', label: 'Model' },
      { key: 'providerType', label: 'Provider' },
      { key: 'requestPath', label: 'Path' },
      { key: 'statusCode', label: 'Status', type: 'number' },
      { key: 'totalTokens', label: 'Tokens', type: 'number' },
      { key: 'cost', label: 'Cost', type: 'cost' },
      { key: 'duration', label: 'Duration' },
      { key: 'countryCode', label: 'Country' },
      { key: 'userAgent', label: 'Client' },
    ],
    note: '110,904 rows on the demo tenant. The distinct models seen in gateway traffic are a separate call: GET /v1/Feed/gateway/v2/models returns a bare array of 43 model strings — useful for the model-deprecation insight but not a table.' },

  { id: 'mcp-tools', name: 'MCP Tools', group: 'Analytics', origin: 'Monitoring',
    description: 'MCP servers registered as tools — endpoint, provider, credentials, routing.',
    verified: 'live', method: 'GET', path: '/v1/Tools',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'name', SortDirection: 'ASC', categories: 'Mcp' },
    recordsPath: 'items',
    columns: [
      { key: 'name', label: 'Tool' },
      { key: 'toolType', label: 'Type' },
      { key: 'provider', label: 'Provider' },
      { key: 'apiEndpoint', label: 'Endpoint' },
      { key: 'projectName', label: 'Project' },
      { key: 'routeThroughACC', label: 'Via gateway', type: 'bool' },
      { key: 'useJwtForwarding', label: 'JWT forward', type: 'bool' },
      { key: 'createdAt', label: 'Created', type: 'date' },
    ],
    note: 'Drop `categories=Mcp` for the full tool catalogue. A flat id/name list across every project is at /v1/Tools/summary?includeGlobal=true (238 entries on the demo tenant).' },

  { id: 'mcp-request-log', name: 'MCP Request Log', group: 'Analytics', origin: 'MCP Gateway',
    description: 'Individual MCP calls through the gateway — method, tool, latency, outcome.',
    verified: 'live', method: 'GET', path: '/api/v1/RequestLog', host: MCP_GATEWAY,
    query: () => {
      const end = new Date()
      return { startDate: new Date(end.getTime() - 7 * 86400000).toISOString(), endDate: end.toISOString(), skip: 0, take: 50 }
    },
    recordsPath: 'items',
    columns: [
      { key: 'startTime', label: 'Timestamp', type: 'date' },
      { key: 'gatewayName', label: 'Gateway' },
      { key: 'requestMethod', label: 'Method' },
      { key: 'requestType', label: 'Type' },
      { key: 'assetName', label: 'Asset' },
      { key: 'status', label: 'Status', type: 'status' },
      { key: 'durationMs', label: 'Duration ms', type: 'number' },
      { key: 'userId', label: 'User' },
    ],
    note: 'Served by the MCP gateway host ({tenant}.mcp-gateway.airia.ai), not the API host. The window matters — the same call over 24 hours returned nothing while 7 days returned a full page. requestObject/responseObject carry the raw JSON-RPC bodies.' },

  { id: 'mcp-gateways', name: 'MCP Gateways', group: 'Analytics', origin: 'MCP Gateway',
    description: 'Configured MCP gateways, their libraries, and the tools each one exposes.',
    verified: 'live', method: 'GET', path: '/api/v1/GatewayConfiguration', host: MCP_GATEWAY,
    query: { includeInternal: false }, recordsPath: '',
    columns: [
      { key: 'name', label: 'Gateway' },
      { key: 'level', label: 'Level' },
      { key: 'allowedTools', label: 'Allowed tools' },
      { key: 'allowedToolsAll', label: 'All tools', type: 'bool' },
      { key: 'radarEnabled', label: 'Radar', type: 'bool' },
      { key: 'internal', label: 'Internal', type: 'bool' },
      { key: 'updatedAt', label: 'Updated', type: 'date' },
    ],
    note: 'Different from the Studio-side Gateway Configuration feed — this one is the MCP gateway’s own config on {tenant}.mcp-gateway.airia.ai. Period rollups live at /api/v1/analytics/gateway-activity (a summary object, not rows).' },

  { id: 'claude-monitoring', name: 'Claude Monitoring', group: 'Analytics', origin: 'Monitoring',
    description: 'Claude Code / Cowork / claude.ai telemetry via OTel push and Compliance API pull.',
    verified: false, note: 'See se-skills docs/security/claude-monitoring.md. Endpoint not captured.' },

  { id: 'ueba', name: 'UEBA', group: 'Analytics', origin: 'Monitoring',
    description: 'Anomaly detection, user/entity behaviour, MCP traffic analytics.',
    verified: false, note: 'se-skills explicitly flags UEBA as having no captured API — a HAR of the UEBA pages is needed.' },

  // ===================== Cost & Usage (live) =====================
  // Airia's own "Insights" analytics — the pre-aggregated spend view. Not to be
  // confused with Discovery's Insights section, which is the 15 audit use cases.
  costFeed('cost-models', 'models', 'Cost by Model', 'Spend, tokens, and success rate per model.', 'totalCost',
    [{ key: 'modelName', label: 'Model' }, { key: 'aiProviderType', label: 'Provider' }, ...COST_COLS]),

  costFeed('cost-providers', 'llm-providers', 'Cost by Provider', 'Spend and volume rolled up per LLM provider.', 'totalCost',
    [{ key: 'aiProviderType', label: 'Provider' }, { key: 'uniqueModels', label: 'Models', type: 'number' }, ...COST_COLS],
    { note: 'An “Unallocated” row absorbs spend the service could not attribute to a provider — on the demo tenant that is the largest single line, so read the others as a floor. Totals: /metrics/api/v1/Insights/aggregated/llm-providers/totals.' }),

  costFeed('cost-users', 'users', 'Cost by User', 'Spend, executions, and failure rate per user.', 'totalCost',
    [{ key: 'userId', label: 'User id' }, ...COST_COLS,
     { key: 'uniqueAgents', label: 'Agents', type: 'number' },
     { key: 'uniqueConversations', label: 'Conversations', type: 'number' }],
    { note: 'Rows key on userId only — join to the Users feed (/v1/Users) for names and emails. Totals: /metrics/api/v1/Insights/aggregated/users/totals.' }),

  costFeed('cost-projects', 'projects', 'Cost by Project', 'Spend and reliability per project.', 'totalCost',
    [{ key: 'projectId', label: 'Project id' }, ...COST_COLS,
     { key: 'uniqueUsers', label: 'Users', type: 'number' },
     { key: 'avgDuration', label: 'Avg duration', type: 'number' }],
    { note: 'Rows key on projectId — join to the Projects feed (/v1/Project/list) for names.' }),

  costFeed('cost-agents', 'agents', 'Cost by Agent', 'Spend, latency, and failure rate per agent.', 'totalCost',
    [{ key: 'agentName', label: 'Agent' }, { key: 'isTemporary', label: 'Temporary', type: 'bool' }, ...COST_COLS,
     { key: 'avgDuration', label: 'Avg duration', type: 'number' },
     { key: 'uniqueUsers', label: 'Users', type: 'number' }],
    { verified: 'documented',
      note: 'Airia’s own UI calls this with a ProjectId and PageSize=1000; Discovery omits the project filter so it spans the tenant, which is why this one is marked documented rather than live — the unfiltered call has not been confirmed. Failure counts here are large and real: the top agent on the demo tenant shows 14,381 executions at a 0% success rate.' }),

  costFeed('cost-tools', 'tools', 'Cost by Tool', 'Executions and latency per tool, including MCP servers.', 'totalExecutions',
    [{ key: 'toolName', label: 'Tool' }, { key: 'mcpServerId', label: 'MCP server' },
     { key: 'totalExecutions', label: 'Executions', type: 'number' },
     { key: 'successRate', label: 'Success %', type: 'number' },
     { key: 'failureCount', label: 'Failures', type: 'number' },
     { key: 'avgDuration', label: 'Avg duration', type: 'number' },
     { key: 'uniqueAgents', label: 'Agents', type: 'number' },
     { key: 'uniqueUsers', label: 'Users', type: 'number' }],
    { note: 'Tool executions carry no token cost, so the cost columns are zero by design — volume and latency are the signal here. Sorted by executions rather than cost for that reason.' }),

  costFeed('cost-datasources', 'datasources', 'Cost by Data Source', 'Vector search and ingestion cost per data store.', 'totalCost',
    [{ key: 'datastoreName', label: 'Data store' },
     { key: 'totalSearches', label: 'Searches', type: 'number' },
     { key: 'successRate', label: 'Success %', type: 'number' },
     { key: 'searchCost', label: 'Search cost', type: 'cost' },
     { key: 'ingestionCost', label: 'Ingestion cost', type: 'cost' },
     { key: 'totalCost', label: 'Total cost', type: 'cost' },
     { key: 'avgDuration', label: 'Avg duration', type: 'number' },
     { key: 'uniqueUsers', label: 'Users', type: 'number' }],
    { note: 'datastoreName came back empty on every sampled row — join datastoreId to the Data Sources inventory feed for a name.' }),

  // ---- Budgets. From the live OpenAPI spec, not from a capture. ----
  { id: 'budget-transactions', name: 'Budget Transactions', group: 'Cost & Usage', origin: 'Marketplace',
    description: 'Each charged transaction and the budgets it was evaluated against.',
    verified: 'documented', method: 'GET', path: '/api/marketplace/v1/BudgetEvaluationFeed/by-transaction',
    query: { pageNumber: 1, pageSize: 50, sortDirection: 'DESC' }, recordsPath: 'items',
    columns: [
      { key: 'timestamp', label: 'Timestamp', type: 'date' },
      { key: 'userName', label: 'User' },
      { key: 'messageSource', label: 'Source' },
      { key: 'amount', label: 'Amount', type: 'cost' },
      { key: 'result', label: 'Result', type: 'status' },
      { key: 'budgetsEvaluated', label: 'Budgets hit' },
      { key: 'nearestReset', label: 'Next reset', type: 'date' },
      { key: 'executionId', label: 'Execution' },
    ],
    sharesEndpointWith: ['budget-evaluations'],
    note: 'Filters per the spec: startDate, endDate, messageSource, budgetLevel, period, result, threshold. budgetsEvaluated is a nested array of {level, result}, so the table shows a count — drill the raw JSON for the detail. The spec publishes these under /marketplace/v1/…, which 404s; the service actually answers on /api/marketplace/v1/… like its sibling execution feeds. Confirmed by probe: the spec path returns 404 unauthenticated while the /api path returns 401.' },

  { id: 'budget-evaluations', name: 'Budget Evaluations', group: 'Cost & Usage', origin: 'Marketplace',
    description: 'Per-budget state: spent against limit, percent used, and whether it warned or blocked.',
    verified: 'documented', method: 'GET', path: '/api/marketplace/v1/BudgetEvaluationFeed/by-evaluation',
    query: { pageNumber: 1, pageSize: 50, sortDirection: 'DESC' }, recordsPath: 'items',
    columns: [
      { key: 'budgetName', label: 'Budget' },
      { key: 'level', label: 'Level' },
      { key: 'period', label: 'Period' },
      { key: 'spent', label: 'Spent', type: 'cost' },
      { key: 'limit', label: 'Limit', type: 'cost' },
      { key: 'percentUsed', label: '% used', type: 'number' },
      { key: 'thresholdPercent', label: 'Threshold %', type: 'number' },
      { key: 'result', label: 'Result', type: 'status' },
      { key: 'resetsAt', label: 'Resets', type: 'date' },
    ],
    sharesEndpointWith: ['budget-transactions'],
    note: 'The same evaluation feed as Budget Transactions, grouped by budget rather than by transaction — one endpoint family, two views.' },

  { id: 'budget-spend-chart', name: 'Budget Spend Chart', group: 'Cost & Usage', origin: 'Marketplace',
    description: 'Spend per bucket split into counted, warning, and blocked.',
    verified: 'documented', method: 'GET', path: '/api/marketplace/v1/BudgetEvaluationFeed/spend-chart',
    query: { granularity: 'day' }, recordsPath: 'buckets',
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'counted', label: 'Counted', type: 'cost' },
      { key: 'warning', label: 'In warning', type: 'cost' },
      { key: 'blocked', label: 'Blocked', type: 'cost' },
    ],
    note: 'Response also carries a `summary` object (spendCharged, inWarning, blockedAttempted) that the table does not show — the rows here are the `buckets` array. granularity defaults to day; startDate/endDate narrow the window.' },

  // ===================== Inventory (live) =====================
  ...[
    ['inventory-agents', 'Airia Agents', 'InternalAgent', 'Agents defined inside Airia.'],
    ['inventory-external-agents', 'External Agents', 'ExternalAgent', 'Agents discovered outside Airia.'],
    ['inventory-models', 'Models', 'InternalModel', 'Every model registered for use.'],
    ['inventory-tools', 'Tools', 'InternalTools', 'Tools available to agents.'],
    ['inventory-data-sources', 'Data Sources', 'InternalDataSource', 'Data sources under governance.'],
  ].map(([id, name, filter, description]) => ({
    id, name, group: 'Inventory', origin: 'Discover', description, verified: 'live',
    method: 'GET', path: '/v1/AiAssets',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'name', SortDirection: 'ASC', assetsFilter: filter },
    recordsPath: 'assets.items',
    columns: [
      { key: 'displayName', label: 'Name' },
      { key: 'provider', label: 'Provider' },
      { key: 'displayStatus', label: 'Status', type: 'status' },
      { key: 'agentsUsageCount', label: 'Agents', type: 'number' },
      { key: 'projectsUsageCount', label: 'Projects', type: 'number' },
      { key: 'genericId', label: 'Identifier' },
    ],
    note: 'All five Inventory feeds share /v1/AiAssets, separated by assetsFilter.',
  })),

  // ===================== Endpoint (live) =====================
  { id: 'endpoint', name: 'Endpoints', group: 'Endpoint', origin: 'Discover', verified: 'live',
    description: 'Managed devices, their apps, and security posture.',
    method: 'GET', path: '/v1/security/endpoints', recordsPath: '',
    columns: [
      { key: 'hostName', label: 'Device' },
      { key: 'userName', label: 'User' },
      { key: 'appCount', label: 'Apps', type: 'number' },
      { key: 'mcpCount', label: 'MCPs', type: 'number' },
      { key: 'plaintextSecretCount', label: 'Plaintext secrets', type: 'number' },
      { key: 'mdmManaged', label: 'MDM', type: 'bool' },
      { key: 'lastSeen', label: 'Last seen', type: 'date' },
    ],
    drill: { label: 'Device detail', path: '/v1/security/endpoints/{id}', rowKey: 'deviceId' } },

  { id: 'endpoint-apps', name: 'Endpoint Apps', group: 'Endpoint', origin: 'Discover', verified: 'live',
    description: 'Applications seen on managed endpoints.',
    method: 'GET', path: '/v1/security/local-apps', recordsPath: '',
    columns: [
      { key: 'name', label: 'App' },
      { key: 'type', label: 'Type' },
      { key: 'source', label: 'Source' },
      { key: 'provider', label: 'Provider' },
      { key: 'securityScore', label: 'Security score' },
    ] },

  { id: 'endpoint-actions', name: 'Endpoint Reconcile Actions', group: 'Endpoint', origin: 'Discover', verified: 'live',
    description: 'Config changes the endpoint agent applied to route traffic through the gateway.',
    method: 'GET', path: '/v1/security/endpoints/reconcile-actions',
    query: { pageNumber: 1, pageSize: 50 }, recordsPath: 'items',
    columns: [
      { key: 'deviceId', label: 'Device' },
      { key: 'clientId', label: 'Client' },
      { key: 'action', label: 'Action' },
      { key: 'configPath', label: 'Config path' },
      { key: 'applied', label: 'Applied', type: 'bool' },
      { key: 'agentVersion', label: 'Agent' },
    ] },

  // ===================== Discover (live) =====================
  { id: 'code-scanner', name: 'Code Scanner', group: 'Discover', origin: 'Discover', verified: 'live',
    description: 'Repositories under scan and their last run.',
    method: 'GET', path: '/v1/CodeScanner/repositories',
    query: { pageNumber: 1, pageSize: 50 }, recordsPath: 'items',
    columns: [
      { key: 'name', label: 'Repository' },
      { key: 'branch', label: 'Branch' },
      { key: 'isEnabled', label: 'Enabled', type: 'bool' },
      { key: 'lastScanAt', label: 'Last scan', type: 'date' },
      { key: 'repositoryUrl', label: 'URL' },
    ],
    drill: { label: 'Scan runs', path: '/v1/CodeScanner/repositories/{id}/executions', rowKey: 'id',
      query: { PageNumber: 1, PageSize: 25, SortBy: 'createdAt', SortDirection: 'DESC' }, recordsPath: 'items' },
    note: 'A scan run drills further: /v1/CodeScanner/executions/{executionId}/findings and /statistics, plus /v1/CodeScanner/findings/{findingId}/related.' },

  { id: 'cloud-ai-platform', name: 'Cloud AI Platform', group: 'Discover', origin: 'Discover', verified: 'live',
    description: 'OAuth grant and scope changes across connected cloud providers.',
    method: 'GET', path: '/v1/spm/integrations/changes',
    query: { pageNumber: 1, pageSize: 50 }, recordsPath: 'changes',
    columns: [
      { key: 'appName', label: 'App' },
      { key: 'providerType', label: 'Provider' },
      { key: 'operation', label: 'Operation', type: 'status' },
      { key: 'userIdentifier', label: 'Granted by' },
      { key: 'isAIService', label: 'AI service', type: 'bool' },
      { key: 'occurredAt', label: 'Occurred', type: 'date' },
    ] },

  { id: 'spm-sync-runs', name: 'Cloud Sync Runs', group: 'Discover', origin: 'Discover', verified: 'live',
    description: 'Posture-management sync runs per connection.',
    method: 'GET', path: '/v1/spm/sync-runs',
    query: { pageNumber: 1, pageSize: 50, sortBy: 'startedAt', sortDirection: 'DESC' }, recordsPath: 'items',
    columns: [
      { key: 'connectionName', label: 'Connection' },
      { key: 'securePostureProvider', label: 'Provider' },
      { key: 'status', label: 'Status', type: 'status' },
      { key: 'updatedCount', label: 'Updated', type: 'number' },
      { key: 'createdCount', label: 'Created', type: 'number' },
      { key: 'startedAt', label: 'Started', type: 'date' },
    ] },

  { id: 'identity-provider', name: 'Identity Provider', group: 'Discover', origin: 'Platform',
    description: 'The tenant’s external IdP configuration (SAML/OIDC).',
    verified: 'documented', method: 'GET', path: '/v1/ExternalIdentityProvider',
    recordsPath: '', singleton: true,
    notFoundMeans: 'No external identity provider is configured on this tenant. The endpoint is correct — GET /v1/ExternalIdentityProvider documents 404 as a normal response, and an unauthenticated probe returns 401 rather than 404, which is how a live route behaves. Users here sign in through Airia’s own Keycloak, so there is no SAML/OIDC federation to report.',
    note: 'Airia’s own UI calls /v1/IdentityProviders, which does not exist in swagger at all. The real route is /v1/ExternalIdentityProvider (singular), returning ONE config object rather than a list. It also supports PUT to save a config, and POST /v1/ExternalIdentityProvider/validate-jwks to check a JWKS URL. For per-user federation, drill a row in the Users feed instead.' },

  { id: 'users', name: 'Users', group: 'Platform', origin: 'Platform',
    description: 'The tenant user directory — roles, groups, organisations, last login.',
    verified: 'live', method: 'GET', path: '/v1/Users',
    query: { pageNumber: 1, pageSize: 50 }, recordsPath: 'items',
    columns: [
      { key: 'email', label: 'Email' },
      { key: 'firstName', label: 'First name' },
      { key: 'lastName', label: 'Last name' },
      { key: 'isActive', label: 'Active', type: 'bool' },
      { key: 'isIdpProvisioned', label: 'From IdP', type: 'bool' },
      { key: 'roles', label: 'Roles' },
      { key: 'lastLogin', label: 'Last login', type: 'date' },
      { key: 'createdAt', label: 'Created', type: 'date' },
    ],
    drill: { label: 'Federated identities', path: '/v1/Users/{id}/federatedIdentities', rowKey: 'id', recordsPath: '' },
    note: 'Drilling a user shows which external IdP identities are linked to them — the practical “identity” view, since /v1/ExternalIdentityProvider only returns tenant-level config. Keycloak pushes events to /v1/keycloak-webhook.' },

  // ============ Found in swagger.yaml, not in the original HAR ============
  { id: 'audit-log', name: 'Audit Log', group: 'System', origin: 'Platform',
    description: 'Who changed what, when — resource, operation, actor, severity, outcome.',
    verified: 'documented', method: 'GET', path: '/v1/AuditLog/entries',
    query: { Page: 1, PageSize: 50 }, recordsPath: 'items',
    drill: { label: 'Audit entry', path: '/v1/AuditLog/entries/{id}', rowKey: 'id' },
    note: 'Paging only. SortBy=timestamp&SortDirection=DESC returned 400 — the spec declares both as free-form strings but the server validates the value, and "timestamp" is not one it accepts. Page is capped at 1000 and PageSize at 100. Filters: ResourceTypes, Operations, ActorIds, ProjectIds, Severities, Success, StartDate/EndDate, SearchTerm. Also /v1/AuditLog/search, /v1/AuditLog/recent-modifications, and CSV via /v1/AuditLog/export/csv.' },

  { id: 'security-inventory', name: 'Security Inventory', group: 'Inventory', origin: 'Security',
    description: 'Unified security inventory — SPM entities plus code-scanner findings in one list.',
    verified: 'documented', method: 'GET', path: '/v1/Security/inventory',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'name', SortDirection: 'ASC' }, recordsPath: 'items',
    drill: { label: 'Inventory item', path: '/v1/Security/inventory/{id}', rowKey: 'id' },
    note: 'Takes a `category` filter. Rollup counts come from /v1/Security/stats.' },

  { id: 'constraint-rules', name: 'Constraint Rules', group: 'Security Events', origin: 'Security',
    description: 'The constraint rules themselves — the policy behind the enforcement feed.',
    verified: 'documented', method: 'GET', path: '/v1/Constraint',
    query: { offset: 0, limit: 50, includeGlobal: true, isActive: true }, recordsPath: '',
    drill: { label: 'Rule', path: '/v1/Constraint/{id}', rowKey: 'id' },
    note: 'Configuration, not events — pair it with Agent Constraint Enforcement to see rules and their decisions together. /v1/Constraint/active lists only live rules.' },

  { id: 'agent-feedback', name: 'Agent Feedback', group: 'Activity', origin: 'Studio',
    description: 'Thumbs-up/down and written feedback users left on agent responses.',
    verified: 'documented', method: 'GET', path: '/v1/AgentFeedback',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'createdAt', SortDirection: 'DESC' }, recordsPath: 'items',
    drill: { label: 'Feedback', path: '/v1/AgentFeedback/{id}', rowKey: 'id' },
    note: 'Filterable by status, agentId, projectId.' },

  { id: 'spm-connections', name: 'Cloud Connections', group: 'Discover', origin: 'Discover',
    description: 'Configured cloud posture-management connections and their agent counts.',
    verified: 'documented', method: 'GET', path: '/v1/spm/connections',
    query: { PageNumber: 1, PageSize: 50, SortBy: 'name', SortDirection: 'ASC' }, recordsPath: 'items',
    drill: { label: 'Connection agents', path: '/v1/spm/connections/{id}/agents', rowKey: 'id',
      query: { PageNumber: 1, PageSize: 25 }, recordsPath: 'items' },
    note: 'Counts: /v1/spm/connections/agent-counts. Providers: /v1/spm/providers.' },

  // ===================== Platform (live) =====================
  { id: 'projects', name: 'Projects', group: 'Platform', origin: 'Platform', verified: 'live',
    description: 'Projects that scope agents and assets.',
    method: 'GET', path: '/v1/Project/list', recordsPath: '',
    columns: [
      { key: 'name', label: 'Project' },
      { key: 'description', label: 'Description' },
      { key: 'projectType', label: 'Type' },
      { key: 'updatedAt', label: 'Updated', type: 'date' },
    ] },

  { id: 'artifacts', name: 'Artifacts', group: 'Platform', origin: 'Platform', verified: 'live',
    description: 'Artifacts generated inside conversations.',
    method: 'GET', path: '/v1/Artifact',
    query: { pageNumber: 1, pageSize: 50, sortBy: 'id', sortDirection: 'ASC' }, recordsPath: 'items',
    columns: [
      { key: 'name', label: 'Artifact' },
      { key: 'conversationId', label: 'Conversation' },
      { key: 'isBookmarked', label: 'Bookmarked', type: 'bool' },
      { key: 'createdAt', label: 'Created', type: 'date' },
    ] },
]

export const feedById = (id) => FEEDS.find((f) => f.id === id)
export const feedsByGroup = (group) => FEEDS.filter((f) => f.group === group)
export const isLoadable = (f) => Boolean(f?.verified && f?.path)

export const VERIFY_LABEL = {
  live: 'Verified live',
  documented: 'Documented',
}

// Sibling feeds that hit the same endpoint — surfaced in the UI so the
// relationship is visible rather than surprising.
export function relatedFeeds(feed) {
  if (!feed?.path) return []
  return FEEDS.filter((f) => f.id !== feed.id && f.path === feed.path)
}

// Tone for a status-ish cell value.
export function statusTone(value) {
  const v = String(value).toLowerCase()
  if (['success', 'ok', 'healthy', 'passed', 'allowed', 'true', 'completed', 'enabled', 'processed'].includes(v)) return 'ok'
  if (['at risk', 'failed', 'error', 'blocked', 'violation', 'false', 'denied'].includes(v)) return 'bad'
  return 'warn'
}

// Render a raw API value for a table cell.
export function formatCell(value, type) {
  if (value == null || value === '') return '—'
  if (type === 'bool' || typeof value === 'boolean') return value ? 'Yes' : 'No'
  // Cost arrives as a number from the metrics rollups and as a decimal *string*
  // from the execution ledger. Sub-cent values are common, hence 4 decimals.
  if (type === 'cost') {
    const n = Number(value)
    return Number.isNaN(n) ? String(value) : `$${n.toFixed(n !== 0 && Math.abs(n) < 0.01 ? 4 : 2)}`
  }
  if (type === 'number') return new Intl.NumberFormat().format(value)
  if (type === 'date') {
    const d = new Date(value)
    return Number.isNaN(+d) ? String(value) : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  }
  if (typeof value === 'object') return Array.isArray(value) ? `${value.length} items` : '{…}'
  return String(value)
}

// Columns for feeds whose field names aren't confirmed yet: derive from the
// first row, preferring scalars and skipping noisy id/tenant plumbing.
const SKIP = /^(tenantId|id|.*Id)$/i
export function deriveColumns(rows) {
  const first = rows.find((r) => r && typeof r === 'object')
  if (!first) return []
  const keys = Object.keys(first)
  const scalar = keys.filter((k) => first[k] === null || typeof first[k] !== 'object')
  const preferred = scalar.filter((k) => !SKIP.test(k))
  return (preferred.length ? preferred : scalar).slice(0, 9).map((key) => ({
    key,
    label: key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()),
    type: /At$|^timestamp$|Date$/i.test(key) ? 'date' : typeof first[key] === 'number' ? 'number' : /status|state|action/i.test(key) ? 'status' : undefined,
  }))
}
