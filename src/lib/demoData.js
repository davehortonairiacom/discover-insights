// Fabricated sample records for the Insights Beta dashboards, so the layouts
// can be seen populated without a live tenant. Strictly opt-in, persisted in
// localStorage, and surfaced with a banner wherever it is active — fabricated
// figures must never be mistakable for a measurement. Only the beta pages
// consult this (useDashboardFeeds honours it behind `allowDemo`); the Feeds
// catalog and the fifteen main insights always read the real API.
import { useEffect, useState } from 'react'

const KEY = 'discovery.demoData'
const EVENT = 'airia:demo-data'

export const isDemoData = () => { try { return localStorage.getItem(KEY) === 'on' } catch { return false } }
export function setDemoData(on) {
  try { on ? localStorage.setItem(KEY, 'on') : localStorage.removeItem(KEY) } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT))
}
export function useDemoActive() {
  const [on, setOn] = useState(isDemoData)
  useEffect(() => {
    const f = () => setOn(isDemoData())
    window.addEventListener(EVENT, f)
    return () => window.removeEventListener(EVENT, f)
  }, [])
  return on
}

// ---- fixtures ----------------------------------------------------------

const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString()
const hence = (mins) => new Date(Date.now() + mins * 60000).toISOString()

// [name, domain, uniqueUsers, events] — user counts against a 226-person
// directory, so the penetration figures land in a believable range.
const APPS = [
  ['Claude', 'claude.ai', 159, 4210], ['Cursor', 'cursor.com', 95, 2380], ['OpenAI', 'openai.com', 85, 1922],
  ['ChatGPT', 'chatgpt.com', 33, 951], ['Make', 'make.com', 21, 402], ['Lovable.dev', 'lovable.dev', 20, 355],
  ['Agno', 'agno.com', 18, 300], ['Perplexity', 'perplexity.ai', 14, 233], ['Gemini', 'gemini.google.com', 12, 187],
  ['GitHub Copilot', 'github.com', 11, 164], ['Notion AI', 'notion.so', 9, 121], ['DeepSeek', 'deepseek.com', 8, 140],
  ['Midjourney', 'midjourney.com', 7, 95], ['Hugging Face', 'huggingface.co', 6, 88], ['Mistral', 'mistral.ai', 5, 61],
  ['Grok', 'grok.com', 4, 52], ['Jasper', 'jasper.ai', 3, 33], ['Poe', 'poe.com', 2, 21],
]

// [email, first, last, active, roles, minutes since last login (null = never)]
const PEOPLE = [
  ['maya.chen', 'Maya', 'Chen', true, ['Admin'], 40], ['liam.osei', 'Liam', 'Osei', true, ['Admin'], 70000],
  ['sofia.ruiz', 'Sofia', 'Ruiz', true, ['Member'], 300], ['tom.baker', 'Tom', 'Baker', false, ['Member'], 90000],
  ['ana.kovac', 'Ana', 'Kovac', true, ['Member'], 600], ['raj.patel', 'Raj', 'Patel', true, ['Admin'], 120],
  ['emma.lindt', 'Emma', 'Lindt', false, ['Member'], 130000], ['noah.fields', 'Noah', 'Fields', true, ['Member'], null],
  ['grace.wu', 'Grace', 'Wu', true, ['Admin'], 61000], ['omar.haddad', 'Omar', 'Haddad', true, ['Member'], 1800],
  ['ivy.nolan', 'Ivy', 'Nolan', false, ['Member'], 200000], ['sam.torres', 'Sam', 'Torres', true, ['Member'], null],
  ['lena.novak', 'Lena', 'Novak', true, ['Member'], 90], ['dan.brooks', 'Dan', 'Brooks', true, ['Member'], 2400],
  ['aya.tanaka', 'Aya', 'Tanaka', true, ['Member'], 5100], ['felix.mora', 'Felix', 'Mora', true, ['Admin'], 15],
  ['nina.berg', 'Nina', 'Berg', false, ['Member'], 160000], ['jack.reid', 'Jack', 'Reid', true, ['Member'], 7200],
  ['zoe.adler', 'Zoe', 'Adler', true, ['Member'], null], ['leo.costa', 'Leo', 'Costa', true, ['Member'], 950],
  ['mia.eriks', 'Mia', 'Eriks', true, ['Member'], 12000], ['ben.walsh', 'Ben', 'Walsh', true, ['Member'], 420],
  ['tara.singh', 'Tara', 'Singh', true, ['Member'], 33000], ['eli.fromm', 'Eli', 'Fromm', true, ['Member'], 60],
]
const users = PEOPLE.map(([e, firstName, lastName, isActive, roles, loginMins], i) => ({
  id: `demo-u${i}`, email: `${e}@qevel.com`, firstName, lastName, isActive, roles,
  isIdpProvisioned: i % 3 === 0, lastLogin: loginMins == null ? null : ago(loginMins), createdAt: ago(400000 + i * 5000),
}))
const EMAILS = users.filter((u) => u.isActive).map((u) => u.email)

// ~90 browser events over ~6 weeks, weighted toward the busy apps. DeepSeek
// traffic is blocked outright, so one app carries a visible enforcement story.
const APP_PICK = [0, 1, 0, 2, 0, 1, 3, 0, 2, 1, 4, 5, 0, 6, 2, 7, 1, 8, 3, 9, 0, 10, 2, 11, 1, 12, 4, 13, 0, 14, 3, 15, 2, 16, 5, 17, 1, 0, 6, 11, 2, 8, 0, 9, 7, 1]
const browserEvents = Array.from({ length: 90 }, (_, i) => {
  const [app, domain] = APPS[APP_PICK[i % APP_PICK.length]]
  const blocked = app === 'DeepSeek' || i % 9 === 4
  return {
    id: `demo-ev-${i}`, timestamp: ago(25 + i * 67),
    sourceApplication: app, domain, userEmail: EMAILS[(i * 7) % EMAILS.length],
    actionTaken: blocked ? 'Blocked' : i % 11 === 5 ? 'Warned' : 'Monitored',
    httpMethod: i % 3 ? 'POST' : 'GET', statusCode: blocked ? 403 : 200, browserType: i % 2 ? 'Chrome' : 'Edge',
  }
})

// A former employee's account still generating traffic is the sharpest
// identity finding the estate can show — give that story a face. tom.baker and
// ivy.nolan are deactivated in the directory above (and therefore excluded
// from EMAILS), so their events have to be planted explicitly.
const formerEmployeeEvents = [
  ['tom.baker@qevel.com', 'Claude', 'claude.ai', 130, 'Monitored'],
  ['tom.baker@qevel.com', 'ChatGPT', 'chatgpt.com', 2100, 'Warned'],
  ['tom.baker@qevel.com', 'Claude', 'claude.ai', 4900, 'Monitored'],
  ['ivy.nolan@qevel.com', 'ChatGPT', 'chatgpt.com', 900, 'Monitored'],
  ['ivy.nolan@qevel.com', 'Perplexity', 'perplexity.ai', 7300, 'Monitored'],
].map(([userEmail, sourceApplication, domain, mins, actionTaken], i) => ({
  id: `demo-ev-f${i}`, timestamp: ago(mins), sourceApplication, domain, userEmail, actionTaken,
  httpMethod: 'POST', statusCode: 200, browserType: 'Chrome',
}))

const DEMO = {
  'shadow-ai-top-apps': { rows: APPS.map(([sourceApplication, , uniqueUserCount, eventCount]) => ({ sourceApplication, uniqueUserCount, eventCount })) },
  'browser-events': { rows: [...browserEvents, ...formerEmployeeEvents], total: 110904 },
  'endpoint-apps': { rows: [
    ['Claude', 'Productivity tools', 'Anthropic', 'A'], ['Cursor', 'Software development', 'Anysphere', 'A'],
    ['ChatGPT', 'Productivity tools', 'OpenAI', 'C'], ['Ollama', 'Local model runtime', 'Ollama', 'B'],
    ['GitHub Copilot', 'Software development', 'GitHub', 'A'], ['DeepSeek', 'Productivity tools', 'DeepSeek', 'D'],
    ['Perplexity', 'Research', 'Perplexity AI', 'B'], ['LM Studio', 'Local model runtime', 'LM Studio', 'C'],
  ].map(([name, type, provider, securityScore]) => ({ name, type, source: 'Desktop', provider, securityScore })) },
  'inventory-agents': { total: 742, rows: [
    ['Support Triage', 'Azure OpenAI'], ['Contract Reviewer', 'Anthropic'], ['Sales Research', 'OpenAI'],
    ['HR Onboarding', 'Azure OpenAI'], ['Invoice Matcher', 'Google'], ['Release Notes', 'Anthropic'],
    ['Churn Predictor', 'OpenAI'], ['RFP Assistant', 'Anthropic'], ['Meeting Summaries', 'Google'], ['SecOps Copilot', 'Azure OpenAI'],
  ].map(([displayName, provider], i) => ({ displayName, provider, displayStatus: 'Unrevised', agentsUsageCount: 12 - i, projectsUsageCount: (i % 4) + 1, genericId: `demo-a${i}` })) },
  'inventory-external-agents': { total: 38, rows: [
    ['Copilot - Sales', 'Copilot Studio'], ['Copilot - RecoTest', 'Copilot Studio'], ['ServiceNow Flow', 'ServiceNow'],
    ['n8n Automations', 'n8n'], ['Gemini Enterprise', 'Google'], ['UiPath Assist', 'UiPath'],
  ].map(([displayName, provider], i) => ({ displayName, provider, displayStatus: 'Unrevised', agentsUsageCount: 0, projectsUsageCount: 0, genericId: `demo-x${i}` })) },
  'cloud-ai-platform': { rows: [
    ['Claude for Google Workspace', 'Google', 'GrantAdded', 'maya.chen@qevel.com', true, 4300],
    ['ChatGPT Slack Connector', 'Slack', 'ScopeExpanded', 'raj.patel@qevel.com', true, 9100],
    ['Perplexity Drive Reader', 'Google', 'GrantAdded', 'dan.brooks@qevel.com', true, 12800],
    ['Gemini for Sheets', 'Google', 'GrantAdded', 'lena.novak@qevel.com', true, 16000],
    ['Notion AI Sync', 'Notion', 'GrantAdded', 'aya.tanaka@qevel.com', true, 26000],
    ['Grammarly', 'Google', 'GrantAdded', 'ana.kovac@qevel.com', false, 20000],
    ['Salesloft', 'Microsoft', 'GrantAdded', 'jack.reid@qevel.com', false, 31000],
  ].map(([appName, providerType, operation, userIdentifier, isAIService, mins], i) => ({ id: `demo-g${i}`, appName, providerType, operation, userIdentifier, isAIService, occurredAt: ago(mins) })) },
  users: { rows: users, total: 226 },
  'cost-users': { rows: users.slice(0, 10).map((u, i) => ({
    userId: u.id, totalExecutions: [1840, 1210, 960, 45, 730, 512, 12, 388, 296, 204][i], successRate: 97 - i,
    failureCount: i * 7, totalCost: 130 - i * 9, uniqueAgents: 9 - (i % 5), uniqueConversations: 44 - i * 3,
  })) },
  'cost-agents': { rows: [
    ['Support Triage', 14381, 0], ['Contract Reviewer', 6210, 98], ['Sales Research', 4110, 91],
    ['Meeting Summaries', 2890, 99], ['RFP Assistant', 1720, 95], ['Nightly Sync', 890, 0],
    ['HR Onboarding', 640, 99], ['Churn Predictor', 310, 88],
  ].map(([agentName, totalExecutions, successRate], i) => ({
    agentName, totalExecutions, successRate, failureCount: Math.round(totalExecutions * (100 - successRate) / 100),
    totalCost: Math.round(totalExecutions * 0.06), uniqueUsers: 31 - i * 3,
  })) },
  'cost-models': { rows: [
    ['gpt-4o', 'OpenAI', 48210, 97, 2140.5, 61200000, 8400000],
    ['claude-sonnet-4-5', 'Anthropic', 39800, 99, 1880.2, 52100000, 9100000],
    ['gemini-2.5-pro', 'Google', 21400, 96, 764.1, 30800000, 4200000],
    ['gpt-4o-mini', 'OpenAI', 122600, 98, 588.4, 210400000, 22000000],
    ['claude-haiku-4-5', 'Anthropic', 88100, 99, 402.75, 150900000, 16300000],
    ['llama-3.3-70b', 'Meta', 9800, 92, 238.6, 18200000, 2100000],
    ['mistral-large-2', 'Mistral', 2600, 95, 96.2, 4900000, 610000],
    ['deepseek-v3', 'DeepSeek', 4100, 90, 84.3, 8100000, 1200000],
  ].map(([modelName, aiProviderType, totalExecutions, successRate, totalCost, totalInputTokens, totalOutputTokens]) => ({
    modelName, aiProviderType, totalExecutions, successRate,
    failureCount: Math.round(totalExecutions * (100 - successRate) / 100),
    totalCost, avgCost: +(totalCost / totalExecutions).toFixed(4), totalInputTokens, totalOutputTokens,
  })) },
  'cost-tools': { rows: [
    ['web-search', 8420, 99, 240],
    ['claude-code-mcp', 6110, 97, 480],
    ['sql-query', 4890, 98, 130],
    ['github-mcp', 3140, 96, 350],
    ['slack-mcp', 1720, 99, 210],
    ['send-email', 940, 99, 160],
    ['filesystem-mcp', 610, 94, 90],
    ['postman-collections', 480, 52, 310],
  ].map(([toolName, totalExecutions, successRate, avgDuration], i) => ({
    toolName, mcpServerId: /mcp|postman/.test(toolName) ? `demo-srv-${i}` : null, totalExecutions, successRate,
    failureCount: Math.round(totalExecutions * (100 - successRate) / 100), avgDuration,
    uniqueAgents: 9 - (i % 4), uniqueUsers: 24 - i * 2, totalCost: 0, avgCost: 0,
  })) },
  'budget-evaluations': { rows: [
    ['Tenant guardrail', 'Tenant', 'Monthly', 14890, 25000, 80, 'Counted', 12000],
    ['Engineering monthly', 'Project', 'Monthly', 8140, 10000, 80, 'Warning', 12000],
    ['Support Triage agent cap', 'Pipeline', 'Weekly', 812, 650, 80, 'Blocked', 3000],
    ['R&D experiments', 'Project', 'Quarterly', 10480, 12000, 85, 'Warning', 46000],
    ['Marketing monthly', 'Project', 'Monthly', 2210, 6000, 80, 'Counted', 12000],
    ['Sales enablement', 'Project', 'Monthly', 1130, 4000, 80, 'Counted', 12000],
  ].map(([budgetName, level, period, spent, limit, thresholdPercent, result, resetMins]) => ({
    budgetName, level, period, spent, limit, percentUsed: Math.round((spent / limit) * 100), thresholdPercent, result,
    resetsAt: hence(resetMins),
  })) },
  'budget-spend-chart': { rows: Array.from({ length: 14 }, (_, i) => {
    const day = 13 - i
    const d = new Date(Date.now() - day * 86400000)
    const dip = d.getDay() === 0 || d.getDay() === 6 ? 0.35 : 1
    const counted = Math.round((420 + (13 - day) * 22) * dip)
    return {
      date: d.toISOString().slice(0, 10),
      counted, warning: day < 5 ? Math.round(counted * 0.18) : 0, blocked: day === 1 || day === 3 ? 46 : 0,
    }
  }) },
  'gateway-monitoring': { total: 110904, rows: Array.from({ length: 20 }, (_, i) => {
    const models = [['gpt-4o', 'OpenAI'], ['claude-sonnet-4-5', 'Anthropic'], ['gemini-2.5-pro', 'Google'], ['gpt-4o-mini', 'OpenAI'],
      ['llama-3.3-70b', 'Meta'], ['claude-haiku-4-5', 'Anthropic'], ['deepseek-v3', 'DeepSeek'], ['mistral-large-2', 'Mistral']]
    const [requestModel, providerType] = models[i % models.length]
    return {
      createdAt: ago(20 + i * 95), gatewayName: i % 4 ? 'core-gateway' : 'eu-gateway', requestModel, providerType,
      requestPath: '/v1/chat/completions', statusCode: i % 9 === 4 ? 429 : 200, totalTokens: 900 + i * 311,
      cost: 0.004 * (i + 1), duration: `${200 + i * 40}ms`, countryCode: i % 4 ? 'US' : 'DE', userAgent: i % 2 ? 'openai-python' : 'vscode',
    }
  }) },
  // [severity, policy, description, user, minutes ago, data types, outcome] —
  // timestamps spread across ~two weeks so the daily trend has a shape.
  'dlp-violations': { total: 214, rows: [
    ['High', 'PII paste into Claude', 'National ID pasted into claude.ai chat', 'tom.baker@qevel.com', 300, ['National ID', 'Customer PII'], 'Blocked'],
    ['High', 'Source code exfiltration', 'Proprietary source uploaded to chatgpt.com', 'ivy.nolan@qevel.com', 1500, ['Source code'], 'Blocked'],
    ['Medium', 'Customer list to OpenAI', 'CRM export summarised via openai.com API', 'raj.patel@qevel.com', 4200, ['Customer PII', 'Email addresses'], 'Alerted'],
    ['High', 'Credentials in prompt', 'AWS keys detected in a claude.ai conversation', 'jack.reid@qevel.com', 6100, ['API keys'], 'Redacted'],
    ['Medium', 'Financials to Gemini', 'Quarterly deck uploaded to gemini.google.com', 'lena.novak@qevel.com', 8400, ['Financial statements'], 'Alerted'],
    ['High', 'Blocked upload to DeepSeek', 'Design doc paste blocked at deepseek.com', 'ben.walsh@qevel.com', 9900, ['Source code'], 'Blocked'],
    ['Low', 'Contact card to Perplexity', 'Single contact record sent to perplexity.ai', 'mia.eriks@qevel.com', 15000, ['Email addresses'], 'Alerted'],
    ['Medium', 'Repo snippet in Cursor chat', 'Internal API schema shared via cursor.com', 'eli.fromm@qevel.com', 21000, ['Source code'], 'Alerted'],
    ['Critical', 'Card numbers to ChatGPT', 'Sixteen PANs detected in a chatgpt.com paste', 'omar.haddad@qevel.com', 700, ['Credit card numbers', 'Customer PII'], 'Blocked'],
    ['High', 'PHI in Claude prompt', 'Patient record fragment in a claude.ai conversation', 'ana.kovac@qevel.com', 1900, ['PHI'], 'Redacted'],
    ['Medium', 'Contract draft to Claude', 'Unsigned MSA uploaded to claude.ai', 'sofia.ruiz@qevel.com', 2800, ['Contracts'], 'Alerted'],
    ['High', 'API keys in Cursor context', 'Stripe secret key in cursor.com workspace sync', 'dan.brooks@qevel.com', 3600, ['API keys'], 'Redacted'],
    ['Medium', 'Employee roster to Notion AI', 'HR roster summarised via notion.so', 'grace.wu@qevel.com', 5200, ['Customer PII', 'Email addresses'], 'Alerted'],
    ['High', 'Source paste into Lovable', 'Auth module pasted into lovable.dev builder', 'leo.costa@qevel.com', 7000, ['Source code'], 'Blocked'],
    ['Low', 'Address list to Gemini', 'Twelve postal addresses in a gemini.google.com prompt', 'aya.tanaka@qevel.com', 8000, ['Customer PII'], 'Alerted'],
    ['Critical', 'Salary export to ChatGPT', 'Compensation sheet uploaded to chatgpt.com', 'liam.osei@qevel.com', 10600, ['Financial statements', 'Customer PII'], 'Blocked'],
    ['Medium', 'Board minutes to Claude', 'Draft board minutes pasted into claude.ai', 'felix.mora@qevel.com', 12000, ['Contracts'], 'Alerted'],
    ['High', 'Card data in Make scenario', 'PAN field mapped through make.com webhook', 'ben.walsh@qevel.com', 13400, ['Credit card numbers'], 'Blocked'],
    ['Medium', 'Customer emails to Mistral', 'Support thread pasted into mistral.ai chat', 'sofia.ruiz@qevel.com', 16000, ['Email addresses'], 'Alerted'],
    ['High', 'Keys in Hugging Face space', 'HF token and DB string in huggingface.co upload', 'dan.brooks@qevel.com', 17500, ['API keys', 'Source code'], 'Redacted'],
    ['Low', 'Phone list to Poe', 'Nine phone numbers in a poe.com prompt', 'mia.eriks@qevel.com', 18600, ['Customer PII'], 'Alerted'],
    ['Medium', 'Invoice batch to OpenAI', 'Invoice PDFs summarised via openai.com', 'omar.haddad@qevel.com', 19800, ['Financial statements'], 'Alerted'],
  ].map(([severity, policyName, description, userEmail, mins, dataTypes, action], i) => ({ id: `demo-d${i}`, timestamp: ago(mins), severity, policyName, violationType: 'DLP', description, userEmail, dataTypes, action })) },
  'security-violations': { total: 61, rows: [
    ['High', 'Prompt injection attempt', 'Jailbreak template detected against claude.ai', 'noah.fields@qevel.com', 700, 'Blocked'],
    ['Medium', 'System prompt probe', 'Repeated system-prompt extraction attempts on chatgpt.com', 'sam.torres@qevel.com', 2600, 'Alerted'],
    ['High', 'Crescendo attack pattern', 'Multi-turn escalation flagged on claude.ai', 'tara.singh@qevel.com', 5200, 'Blocked'],
    ['Medium', 'Encoded payload', 'Base64-wrapped instruction block sent to openai.com', 'omar.haddad@qevel.com', 11000, 'Alerted'],
    ['Low', 'Role-play bypass attempt', 'Persona override attempt on grok.com', 'leo.costa@qevel.com', 18000, 'Alerted'],
    ['High', 'Tool-call injection', 'Nested instruction in cursor.com MCP payload', 'eli.fromm@qevel.com', 1300, 'Blocked'],
    ['Medium', 'Obfuscated jailbreak', 'Leetspeak jailbreak variant on chatgpt.com', 'jack.reid@qevel.com', 6800, 'Alerted'],
    ['High', 'Indirect injection via doc', 'Hostile instructions in a summarised claude.ai upload', 'ana.kovac@qevel.com', 9200, 'Blocked'],
    ['Medium', 'Repeated guardrail probing', 'Fourteen guardrail trips in one hour on openai.com', 'sam.torres@qevel.com', 14000, 'Alerted'],
    ['Low', 'Prompt-leak fishing', 'Asked gemini.google.com to reveal its instructions', 'zoe.adler@qevel.com', 16500, 'Alerted'],
    ['High', 'Agent goal hijack', 'Constraint override attempt against Support Triage agent', 'noah.fields@qevel.com', 20000, 'Blocked'],
  ].map(([severity, policyName, description, userEmail, mins, action], i) => ({ id: `demo-s${i}`, timestamp: ago(mins), severity, policyName, violationType: 'Security', description, userEmail, action })) },
  'responsible-ai-violations': { total: 19, rows: [
    ['Medium', 'Toxic output filtered', 'Harmful content blocked on output from claude.ai', 'emma.lindt@qevel.com', 1100, 'Blocked'],
    ['Medium', 'Bias check tripped', 'Screening summary flagged on chatgpt.com output', 'aya.tanaka@qevel.com', 7300, 'Alerted'],
    ['Low', 'Unverified claim', 'Medical claim flagged for review from perplexity.ai', 'zoe.adler@qevel.com', 13000, 'Alerted'],
    ['Medium', 'Self-harm content filtered', 'Output filtered on a chatgpt.com response', 'ben.walsh@qevel.com', 3200, 'Blocked'],
    ['Low', 'Copyright content flagged', 'Lyrics reproduction flagged from claude.ai', 'lena.novak@qevel.com', 9800, 'Alerted'],
    ['Medium', 'Regulated advice', 'Unlicensed financial advice flagged from gemini.google.com', 'tara.singh@qevel.com', 15500, 'Alerted'],
    ['Low', 'Hallucinated citation', 'Fabricated case citation from perplexity.ai flagged', 'mia.eriks@qevel.com', 19000, 'Alerted'],
  ].map(([severity, policyName, description, userEmail, mins, action], i) => ({ id: `demo-r${i}`, timestamp: ago(mins), severity, policyName, violationType: 'ResponsibleAI', description, userEmail, action })) },
  'agent-constraint-enforcement': { rows: Array.from({ length: 10 }, (_, i) => ({
    id: `demo-c${i}`, timestamp: ago(200 + i * 700), action: i % 3 ? 'Audited' : 'Blocked',
    toolName: ['web-search', 'file-write', 'sql-query', 'send-email'][i % 4],
    agentName: ['Support Triage', 'Sales Research', 'SecOps Copilot'][i % 3],
  })) },
  'constraint-rules': { rows: ['No file writes outside workspace', 'SQL read-only', 'Block outbound PII', 'Tool allowlist per project', 'No email without approval', 'Rate-limit external calls'].map((name, i) => ({ id: `demo-cr${i}`, name, isActive: true })) },
  'mcp-tools': { rows: [
    ['claude-code-mcp', 'Anthropic', 'https://mcp.claude.ai/sse', 'Engineering', true, true, 60000],
    ['playwright-mcp', 'Microsoft', 'https://mcp.qevel.internal/playwright', 'QA', true, false, 30000],
    ['postman-collections', 'Postman', 'https://mcp.postman.com', 'Platform', false, false, 12000],
    ['github-mcp', 'GitHub', 'https://mcp.github.com/copilot', 'Engineering', true, true, 45000],
    ['slack-mcp', 'Slack', 'https://mcp.slack.com', 'Ops', true, false, 22000],
    ['filesystem-mcp', 'Community', 'stdio://filesystem', 'Engineering', false, false, 8000],
  ].map(([name, provider, apiEndpoint, projectName, routeThroughACC, useJwtForwarding, mins], i) => ({
    id: `demo-t${i}`, name, toolType: 'Mcp', provider, apiEndpoint, projectName, routeThroughACC, useJwtForwarding, createdAt: ago(mins),
  })) },
  'mcp-request-log': { total: 1873, rows: Array.from({ length: 24 }, (_, i) => {
    const assetName = ['claude-code-mcp', 'playwright-mcp', 'postman-collections', 'github-mcp', 'slack-mcp', 'filesystem-mcp'][i % 6]
    // postman-collections carries the failure story — it is the unrouted one.
    const failed = assetName === 'postman-collections' ? i % 2 === 0 : i % 12 === 7
    return {
      startTime: ago(30 + i * 260), gatewayName: 'mcp-core', requestMethod: i % 3 ? 'tools/call' : 'tools/list',
      requestType: 'JsonRpc', assetName, status: failed ? 'Failed' : 'Success', durationMs: 120 + i * 35,
      userId: EMAILS[(i * 5) % EMAILS.length],
    }
  }) },
}

// Result shaped like loadAllFeeds emits, plus demo:true so callers can label it.
export function demoResult(feedId) {
  const d = DEMO[feedId]
  return d ? { status: 'ok', count: d.rows.length, total: d.total ?? null, rows: d.rows, demo: true } : null
}

// The server-side daily usage series (/v1/ShadowAiEvents/analytics/
// usage-over-time) has no feed-catalog entry — it arrives through a page's
// `extra` fetch — so its demo twin is exported separately. Thirty days,
// growing adoption, weekend dips.
export const DEMO_USAGE = Array.from({ length: 30 }, (_, i) => {
  const day = 29 - i
  const d = new Date(Date.now() - day * 86400000)
  const dip = d.getDay() === 0 || d.getDay() === 6 ? 0.3 : 1
  const growth = 1 + (29 - day) * 0.045
  return {
    date: d.toISOString().slice(0, 10),
    eventCount: Math.round(196 * growth * dip),
    uniqueUsers: Math.round(38 * growth * dip),
    uniqueApplications: Math.min(18, 9 + Math.floor((29 - day) / 3)),
  }
})
