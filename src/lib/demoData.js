// Demo data: a fabricated tenant, opt-in from the top bar, stored in
// localStorage, and surfaced with a banner wherever it is active — fabricated
// figures must never be mistaken for a live response.
//
// It models a ~4,200-person company. Two rules keep it honest and useful:
//
//   1. Populations come from server-reported totals, and the rows are a page —
//      exactly how the real API behaves. A tenant this size never returns four
//      thousand rows, so pretending it does would teach the wrong lesson about
//      what a count on this screen means.
//   2. Generation is seeded and deterministic. The posture-history feature
//      compares readings across reloads; if the demo jittered, it would read
//      random drift as real movement.
import { useEffect, useState } from 'react'

const KEY = 'discovery.demoData'
const EVENT = 'airia:demo-data'

export const isDemoData = () => { try { return localStorage.getItem(KEY) === 'on' } catch { return false } }
export function setDemoData(on) {
  try { on ? localStorage.setItem(KEY, 'on') : localStorage.removeItem(KEY) } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(EVENT))
}
export function useDemoActive() {
  const [on, setOn] = useState(isDemoData)
  useEffect(() => {
    const sync = () => setOn(isDemoData())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  return on
}

// ---- fixtures ----------------------------------------------------------

const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString()
const hence = (mins) => new Date(Date.now() + mins * 60000).toISOString()

// mulberry32. Deterministic by design — see rule 2 above.
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)]
// Weighted index over a descending series — reproduces the long tail that real
// app-adoption and per-user activity both follow.
const zipf = (r, n, skew = 1.6) => Math.min(n - 1, Math.floor(n * (r() ** skew)))

/* ------------------------------- the estate ------------------------------- */

const DIRECTORY_TOTAL = 4200
const DEVICE_TOTAL = 3860

// [name, domain, uniqueUsers, eventsPerUser] — user counts are a share of the
// 4,200-person directory, so penetration lands in a believable range.
const APPS = [
  ['Claude', 'claude.ai', 1840, 181], ['Cursor', 'cursor.com', 1120, 154], ['OpenAI', 'openai.com', 980, 132],
  ['ChatGPT', 'chatgpt.com', 762, 118], ['GitHub Copilot', 'github.com', 611, 96], ['Gemini', 'gemini.google.com', 524, 74],
  ['Perplexity', 'perplexity.ai', 431, 58], ['Notion AI', 'notion.so', 318, 41], ['Make', 'make.com', 296, 37],
  ['Lovable.dev', 'lovable.dev', 241, 33], ['Windsurf', 'windsurf.com', 214, 29], ['v0', 'v0.dev', 197, 26],
  ['DeepSeek', 'deepseek.com', 188, 24], ['Replit', 'replit.com', 172, 22], ['Midjourney', 'midjourney.com', 166, 19],
  ['Hugging Face', 'huggingface.co', 149, 17], ['ElevenLabs', 'elevenlabs.io', 131, 15], ['Grok', 'grok.com', 124, 13],
  ['Bolt.new', 'bolt.new', 112, 12], ['Mistral', 'mistral.ai', 108, 11], ['Runway', 'runwayml.com', 94, 9],
  ['Suno', 'suno.com', 81, 8], ['Agno', 'agno.com', 74, 7], ['Jasper', 'jasper.ai', 66, 6],
  ['Manus', 'manus.im', 48, 5], ['Poe', 'poe.com', 39, 4],
]
const APP_EVENTS = APPS.map(([, , users, per]) => users * per)
const BROWSER_EVENT_TOTAL = APP_EVENTS.reduce((n, v) => n + v, 0)

// The named cast. Every hand-written violation, grant and enforcement story
// below refers to these people by email, so they stay first and stay stable.
// [email, first, last, active, roles, minutes since last login (null = never)]
const CAST = [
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

const FIRST = ['Aaron', 'Priya', 'Marcus', 'Hannah', 'Diego', 'Yuki', 'Nadia', 'Oliver', 'Chen', 'Amara', 'Ravi', 'Elise',
  'Tobias', 'Ingrid', 'Kwame', 'Sara', 'Lucas', 'Fatima', 'Henrik', 'Mei', 'Pablo', 'Astrid', 'Idris', 'Clara',
  'Viktor', 'Leila', 'Sean', 'Rosa', 'Anton', 'Naomi', 'Hugo', 'Wren', 'Kiran', 'Petra', 'Malik', 'Juno',
  'Casper', 'Alina', 'Rhys', 'Bianca', 'Otto', 'Sana', 'Emil', 'Talia', 'Bruno', 'Esme', 'Nikhil', 'Freya']
const LAST = ['Okafor', 'Nguyen', 'Silva', 'Whitfield', 'Marsh', 'Ferreira', 'Halvorsen', 'Ibrahim', 'Lindqvist',
  'Delacroix', 'Batista', 'Kowalski', 'Renard', 'Ashford', 'Mbeki', 'Sorensen', 'Vargas', 'Haddon', 'Petrov',
  'Bianchi', 'Ashworth', 'Duarte', 'Krishnan', 'Molnar', 'Fenwick', 'Castellano', 'Aldridge', 'Rasmussen',
  'Ferrante', 'Achebe', 'Voss', 'Kaminski', 'Larkin', 'Osei-Bonsu', 'Tremblay', 'Wexler']

// The directory page: the cast, then generated colleagues. A real tenant this
// size returns a page, so this is 620 of 4,200 and says so via `total`.
const DIRECTORY_PAGE = 620
const people = (() => {
  const r = rng(20260810)
  const seen = new Set(CAST.map((c) => c[0]))
  const out = CAST.map((c) => c)
  while (out.length < DIRECTORY_PAGE) {
    const f = pick(r, FIRST)
    const l = pick(r, LAST)
    const handle = `${f}.${l}`.toLowerCase().replace(/[^a-z.]/g, '')
    if (seen.has(handle)) continue
    seen.add(handle)
    // ~5% of a directory this size is stale — leavers nobody deprovisioned.
    const active = r() > 0.05
    const admin = r() > 0.96
    out.push([handle, f, l, active, [admin ? 'Admin' : 'Member'], r() > 0.08 ? Math.floor(r() * 60000) : null])
  }
  return out
})()

const users = people.map(([e, firstName, lastName, isActive, roles, loginMins], i) => ({
  id: `demo-u${i}`, email: `${e}@qevel.com`, firstName, lastName, isActive, roles,
  isIdpProvisioned: i % 3 === 0, lastLogin: loginMins == null ? null : ago(loginMins), createdAt: ago(400000 + i * 900),
}))
const EMAILS = users.filter((u) => u.isActive).map((u) => u.email)
const CAST_EMAILS = CAST.filter((c) => c[3]).map((c) => `${c[0]}@qevel.com`)

/* ------------------------------ browser events ---------------------------- */

// A page of ~12,000 events over six weeks. Apps follow the long tail above, and a
// minority of heavy users account for most of the traffic — which is what makes
// the per-user activity bands worth drawing.
// Stable per-string seed, so a person's repertoire is the same on every run
// regardless of the order events happen to be generated in.
const hashOf = (s) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const browserEvents = (() => {
  const r = rng(864213)
  const WINDOW_MIN = 42 * 24 * 60
  const rows = []
  // The three smallest apps are new arrivals: nothing older than five days, so
  // the estate has a genuine "appeared this week" story rather than every app
  // dating to the window edge.
  const NEWCOMERS = APPS.length - 3

  // Each person is loyal to a handful of tools. Without this, app choice is
  // independent per event, every user eventually touches every app, and the
  // activity bands inverted — 12,000 events made almost nobody a light user.
  // Repertoire sizes follow a long tail: about half of people use one to three
  // apps, most of the rest four to ten, a small minority far more.
  const repertoires = new Map()
  const repertoireFor = (email) => {
    if (!repertoires.has(email)) {
      const rr = rng(hashOf(email))
      const size = 1 + zipf(rr, 12, 2.2)
      const set = []
      let guard = 0
      while (set.length < size && guard < 60) {
        const idx = zipf(rr, APPS.length)
        if (!set.includes(idx)) set.push(idx)
        guard += 1
      }
      repertoires.set(email, set)
    }
    return repertoires.get(email)
  }

  for (let i = 0; i < 12000; i += 1) {
    // A minority of heavy users account for most of the traffic.
    const heavy = r() > 0.55
    const email = heavy ? EMAILS[zipf(r, Math.min(60, EMAILS.length), 1.1)] : pick(r, EMAILS)
    const rep = repertoireFor(email)
    const appIdx = rep[zipf(r, rep.length, 1.3)]
    const [app, domain] = APPS[appIdx]
    // Recent-weighted so the daily series slopes upward like real adoption.
    const mins = appIdx >= NEWCOMERS
      ? Math.floor(5 * 24 * 60 * r()) + 20
      : Math.floor(WINDOW_MIN * (r() ** 1.7)) + 20
    const blocked = app === 'DeepSeek' || r() > 0.94
    const warned = !blocked && r() > 0.9
    rows.push({
      id: `demo-ev-${i}`, timestamp: ago(mins),
      sourceApplication: app, domain, userEmail: email,
      actionTaken: blocked ? 'Blocked' : warned ? 'Warned' : 'Monitored',
      httpMethod: r() > 0.35 ? 'POST' : 'GET', statusCode: blocked ? 403 : 200,
      browserType: r() > 0.45 ? 'Chrome' : 'Edge',
    })
  }
  return rows
})()

// A former employee's account still generating traffic is the sharpest identity
// finding the estate can show — give that story a face. tom.baker and ivy.nolan
// are deactivated (and so excluded from EMAILS), so their events are planted.
// Scaled with the rest of the page: five planted events would disappear among
// twelve thousand, and a leaver with three sightings reads as noise rather than
// as the finding it is.
const formerEmployeeEvents = (() => {
  const r = rng(707707)
  const anchors = [
    ['tom.baker@qevel.com', 'Claude', 'claude.ai', 130, 'Monitored'],
    ['tom.baker@qevel.com', 'ChatGPT', 'chatgpt.com', 2100, 'Warned'],
    ['tom.baker@qevel.com', 'Claude', 'claude.ai', 4900, 'Monitored'],
    ['ivy.nolan@qevel.com', 'ChatGPT', 'chatgpt.com', 900, 'Monitored'],
    ['ivy.nolan@qevel.com', 'Perplexity', 'perplexity.ai', 7300, 'Monitored'],
  ].map(([userEmail, sourceApplication, domain, mins, actionTaken], i) => ({
    id: `demo-ev-f${i}`, timestamp: ago(mins), sourceApplication, domain, userEmail, actionTaken,
    httpMethod: 'POST', statusCode: 200, browserType: 'Chrome',
  }))

  const leavers = ['tom.baker@qevel.com', 'ivy.nolan@qevel.com']
  const theirApps = [['Claude', 'claude.ai'], ['ChatGPT', 'chatgpt.com'], ['Perplexity', 'perplexity.ai'], ['Cursor', 'cursor.com']]
  for (let i = 0; i < 64; i += 1) {
    const [sourceApplication, domain] = theirApps[zipf(r, theirApps.length, 1.2)]
    const blocked = r() > 0.88
    anchors.push({
      id: `demo-ev-fg${i}`,
      timestamp: ago(Math.floor(42 * 24 * 60 * (r() ** 1.4)) + 45),
      sourceApplication, domain, userEmail: leavers[r() > 0.62 ? 1 : 0],
      actionTaken: blocked ? 'Blocked' : r() > 0.85 ? 'Warned' : 'Monitored',
      httpMethod: r() > 0.4 ? 'POST' : 'GET', statusCode: blocked ? 403 : 200,
      browserType: 'Chrome',
    })
  }
  return anchors
})()

/* -------------------------------- violations ------------------------------- */

// The hand-written incidents carry the specific stories the dashboards drill
// into; generated ones give the severity mix and daily shape a population.
const DLP_CAST = [
  ['High', 'PII paste into Claude', 'National ID pasted into claude.ai chat', 'tom.baker@qevel.com', 300, ['National ID', 'Customer PII'], 'Blocked'],
  ['High', 'Source code exfiltration', 'Proprietary source uploaded to chatgpt.com', 'ivy.nolan@qevel.com', 1500, ['Source code'], 'Blocked'],
  ['Medium', 'Customer list to OpenAI', 'CRM export summarised via openai.com API', 'raj.patel@qevel.com', 4200, ['Customer PII', 'Email addresses'], 'Alerted'],
  ['High', 'Credentials in prompt', 'AWS keys detected in a claude.ai conversation', 'jack.reid@qevel.com', 6100, ['API keys'], 'Redacted'],
  ['Medium', 'Financials to Gemini', 'Quarterly deck uploaded to gemini.google.com', 'lena.novak@qevel.com', 8400, ['Financial statements'], 'Alerted'],
  ['Critical', 'Card numbers to ChatGPT', 'Sixteen PANs detected in a chatgpt.com paste', 'omar.haddad@qevel.com', 700, ['Credit card numbers', 'Customer PII'], 'Blocked'],
  ['High', 'PHI in Claude prompt', 'Patient record fragment in a claude.ai conversation', 'ana.kovac@qevel.com', 1900, ['PHI'], 'Redacted'],
  ['High', 'API keys in Cursor context', 'Stripe secret key in cursor.com workspace sync', 'dan.brooks@qevel.com', 3600, ['API keys'], 'Redacted'],
  ['Critical', 'Salary export to ChatGPT', 'Compensation sheet uploaded to chatgpt.com', 'liam.osei@qevel.com', 10600, ['Financial statements', 'Customer PII'], 'Blocked'],
  ['Medium', 'Employee roster to Notion AI', 'HR roster summarised via notion.so', 'grace.wu@qevel.com', 5200, ['Customer PII', 'Email addresses'], 'Alerted'],
  ['High', 'Source paste into Lovable', 'Auth module pasted into lovable.dev builder', 'leo.costa@qevel.com', 7000, ['Source code'], 'Blocked'],
  ['Critical', 'Bulk PII export to Claude', 'Twelve thousand customer rows pasted into claude.ai', 'felix.mora@qevel.com', 2200, ['Customer PII', 'National ID'], 'Blocked'],
]
const DLP_KINDS = [
  ['Customer records to a chat surface', ['Customer PII'], 'Medium'],
  ['Source snippet pasted into an assistant', ['Source code'], 'Medium'],
  ['Secret detected in prompt', ['API keys'], 'High'],
  ['Financial workbook uploaded', ['Financial statements'], 'High'],
  ['Contract draft shared with an assistant', ['Contracts'], 'Low'],
  ['Contact list in a prompt', ['Email addresses'], 'Low'],
  ['Health record fragment detected', ['PHI'], 'High'],
  ['Payment data in a paste', ['Credit card numbers'], 'Critical'],
]
const dlpRows = (() => {
  const r = rng(551201)
  const rows = DLP_CAST.map(([severity, policyName, description, userEmail, mins, dataTypes, action], i) => ({
    id: `demo-d${i}`, timestamp: ago(mins), severity, policyName, violationType: 'DLP', description, userEmail, dataTypes, action,
  }))
  for (let i = 0; i < 96; i += 1) {
    const [policyName, dataTypes, baseSev] = pick(r, DLP_KINDS)
    const [app, domain] = APPS[zipf(r, 8)]
    const severity = r() > 0.86 ? 'Critical' : r() > 0.55 ? baseSev : r() > 0.3 ? 'Medium' : 'Low'
    rows.push({
      id: `demo-dg${i}`, timestamp: ago(Math.floor(20160 * (r() ** 1.3)) + 60),
      severity, policyName, violationType: 'DLP',
      description: `${policyName} — ${domain}`,
      userEmail: pick(r, EMAILS), dataTypes,
      action: severity === 'Critical' || severity === 'High' ? (r() > 0.5 ? 'Blocked' : 'Redacted') : 'Alerted',
      sourceApplication: app,
    })
  }
  return rows
})()

const SEC_CAST = [
  ['High', 'Prompt injection attempt', 'Jailbreak template detected against claude.ai', 'noah.fields@qevel.com', 700, 'Blocked'],
  ['Medium', 'System prompt probe', 'Repeated system-prompt extraction attempts on chatgpt.com', 'sam.torres@qevel.com', 2600, 'Alerted'],
  ['High', 'Crescendo attack pattern', 'Multi-turn escalation flagged on claude.ai', 'tara.singh@qevel.com', 5200, 'Blocked'],
  ['High', 'Tool-call injection', 'Nested instruction in cursor.com MCP payload', 'eli.fromm@qevel.com', 1300, 'Blocked'],
  ['High', 'Agent goal hijack', 'Constraint override attempt against Support Triage agent', 'noah.fields@qevel.com', 20000, 'Blocked'],
]
const SEC_KINDS = ['Prompt injection attempt', 'System prompt probe', 'Encoded payload', 'Obfuscated jailbreak',
  'Indirect injection via document', 'Repeated guardrail probing', 'Role-play bypass attempt', 'Prompt-leak fishing']
const secRows = (() => {
  const r = rng(770333)
  const rows = SEC_CAST.map(([severity, policyName, description, userEmail, mins, action], i) => ({
    id: `demo-s${i}`, timestamp: ago(mins), severity, policyName, violationType: 'Security', description, userEmail, action,
  }))
  for (let i = 0; i < 42; i += 1) {
    const policyName = pick(r, SEC_KINDS)
    const [, domain] = APPS[zipf(r, 6)]
    const severity = r() > 0.72 ? 'High' : r() > 0.3 ? 'Medium' : 'Low'
    rows.push({
      id: `demo-sg${i}`, timestamp: ago(Math.floor(20160 * (r() ** 1.3)) + 90),
      severity, policyName, violationType: 'Security',
      description: `${policyName} on ${domain}`, userEmail: pick(r, EMAILS),
      action: severity === 'High' ? 'Blocked' : 'Alerted',
    })
  }
  return rows
})()

const RAI_KINDS = ['Toxic output filtered', 'Bias check tripped', 'Unverified claim', 'Self-harm content filtered',
  'Copyright content flagged', 'Regulated advice', 'Hallucinated citation']
const raiRows = (() => {
  const r = rng(913777)
  const rows = []
  for (let i = 0; i < 26; i += 1) {
    const policyName = pick(r, RAI_KINDS)
    const [, domain] = APPS[zipf(r, 6)]
    const severity = r() > 0.62 ? 'Medium' : 'Low'
    rows.push({
      id: `demo-r${i}`, timestamp: ago(Math.floor(20160 * (r() ** 1.2)) + 120),
      severity, policyName, violationType: 'ResponsibleAI',
      description: `${policyName} from ${domain}`,
      userEmail: i < 4 ? CAST_EMAILS[i] : pick(r, EMAILS),
      action: severity === 'Medium' && r() > 0.5 ? 'Blocked' : 'Alerted',
    })
  }
  return rows
})()

/* --------------------------------- devices -------------------------------- */

// The endpoint surface. Without this the coverage strip reports the agent as a
// gap, which is a fact about the fixture rather than about the tenant.
const devices = (() => {
  const r = rng(410099)
  return Array.from({ length: 160 }, (_, i) => {
    const owner = users[Math.floor(r() * users.length)]
    const enforced = r() > 0.34
    return {
      deviceId: `demo-dev-${i}`,
      hostName: `${owner.firstName.toLowerCase()}-${r() > 0.5 ? 'mbp' : 'wks'}-${1000 + i}`,
      userName: owner.email,
      appCount: 2 + Math.floor(r() * 9),
      mcpCount: Math.floor(r() * 5),
      plaintextSecretCount: r() > 0.78 ? 1 + Math.floor(r() * 4) : 0,
      mdmManaged: r() > 0.18,
      policyMode: enforced ? 'Enforce' : 'Monitor',
      routedAppCount: Math.floor(r() * 6),
      lastSeen: ago(Math.floor(r() * 8000) + 10),
    }
  })
})()

/* --------------------------------- gateway -------------------------------- */

const GATEWAY_TOTAL = 4182600
const COUNTRIES = [['US', 0.44], ['GB', 0.17], ['DE', 0.12], ['IN', 0.1], ['AU', 0.06], ['CA', 0.05], ['SG', 0.04], ['BR', 0.02]]
const gatewayRows = (() => {
  const r = rng(600411)
  const models = [['gpt-4o', 'OpenAI'], ['claude-sonnet-4-5', 'Anthropic'], ['gemini-2.5-pro', 'Google'], ['gpt-4o-mini', 'OpenAI'],
    ['llama-3.3-70b', 'Meta'], ['claude-haiku-4-5', 'Anthropic'], ['deepseek-v3', 'DeepSeek'], ['mistral-large-2', 'Mistral']]
  return Array.from({ length: 420 }, (_, i) => {
    const [requestModel, providerType] = models[zipf(r, models.length, 1.2)]
    const roll = r()
    let acc = 0
    const country = (COUNTRIES.find(([, w]) => { acc += w; return roll <= acc }) || COUNTRIES[0])[0]
    const failed = r() > 0.93
    return {
      createdAt: ago(Math.floor(r() * 20160) + 15),
      gatewayName: r() > 0.3 ? 'core-gateway' : 'eu-gateway',
      requestModel, providerType, requestPath: '/v1/chat/completions',
      statusCode: failed ? 429 : 200, totalTokens: 400 + Math.floor(r() * 5200),
      cost: +(0.002 + r() * 0.06).toFixed(4), duration: `${120 + Math.floor(r() * 900)}ms`,
      countryCode: country, userAgent: r() > 0.5 ? 'openai-python' : 'vscode',
    }
  })
})()

/* ------------------------------- cost rollups ------------------------------ */

const costUsers = (() => {
  const r = rng(330912)
  return Array.from({ length: 30 }, (_, i) => {
    const execs = Math.round(9400 / (i + 1.4) + r() * 220)
    return {
      userId: users[i].id, totalExecutions: execs, successRate: 92 + Math.round(r() * 7),
      failureCount: Math.round(execs * 0.03), totalCost: +(execs * 0.062).toFixed(2),
      avgCost: 0.062, uniqueAgents: 3 + Math.floor(r() * 11), uniqueConversations: Math.round(execs / 22),
      totalInputTokens: execs * 1400, totalOutputTokens: execs * 260,
    }
  })
})()

const DEMO = {
  'shadow-ai-top-apps': {
    rows: APPS.map(([sourceApplication, , uniqueUserCount], i) => ({ sourceApplication, uniqueUserCount, eventCount: APP_EVENTS[i] })),
  },
  'browser-events': { rows: [...browserEvents, ...formerEmployeeEvents], total: BROWSER_EVENT_TOTAL },
  endpoint: { total: DEVICE_TOTAL, rows: devices },
  'endpoint-apps': { rows: [
    ['Claude', 'Productivity tools', 'Anthropic', 'A'], ['Cursor', 'Software development', 'Anysphere', 'A'],
    ['ChatGPT', 'Productivity tools', 'OpenAI', 'C'], ['Ollama', 'Local model runtime', 'Ollama', 'B'],
    ['GitHub Copilot', 'Software development', 'GitHub', 'A'], ['DeepSeek', 'Productivity tools', 'DeepSeek', 'D'],
    ['Perplexity', 'Research', 'Perplexity AI', 'B'], ['LM Studio', 'Local model runtime', 'LM Studio', 'C'],
    ['Windsurf', 'Software development', 'Codeium', 'B'], ['Notion AI', 'Productivity tools', 'Notion', 'B'],
    ['Midjourney', 'Creative', 'Midjourney', 'C'], ['ElevenLabs', 'Creative', 'ElevenLabs', 'B'],
    ['Replit', 'Software development', 'Replit', 'C'], ['Hugging Face', 'Research', 'Hugging Face', 'B'],
  ].map(([name, type, provider, securityScore]) => ({ name, type, source: 'Desktop', provider, securityScore })) },
  'spm-connections': { rows: [
    ['Google Workspace', 'Google', 'Active'], ['Microsoft 365', 'Microsoft', 'Active'], ['Slack', 'Slack', 'Active'],
    ['GitHub', 'GitHub', 'Active'], ['Notion', 'Notion', 'Active'], ['Atlassian', 'Atlassian', 'Degraded'],
    ['Salesforce', 'Salesforce', 'Active'],
  ].map(([connectionName, securePostureProvider, status], i) => ({ id: `demo-conn-${i}`, connectionName, securePostureProvider, status })) },
  'inventory-agents': { total: 1850, rows: [
    ['Support Triage', 'Azure OpenAI'], ['Contract Reviewer', 'Anthropic'], ['Sales Research', 'OpenAI'],
    ['HR Onboarding', 'Azure OpenAI'], ['Invoice Matcher', 'Google'], ['Release Notes', 'Anthropic'],
    ['Churn Predictor', 'OpenAI'], ['RFP Assistant', 'Anthropic'], ['Meeting Summaries', 'Google'], ['SecOps Copilot', 'Azure OpenAI'],
  ].map(([displayName, provider], i) => ({ displayName, provider, displayStatus: 'Unrevised', agentsUsageCount: 12 - i, projectsUsageCount: (i % 4) + 1, genericId: `demo-a${i}` })) },
  'inventory-external-agents': { total: 214, rows: [
    ['Copilot - Sales', 'Copilot Studio'], ['Copilot - RecoTest', 'Copilot Studio'], ['ServiceNow Flow', 'ServiceNow'],
    ['n8n Automations', 'n8n'], ['Gemini Enterprise', 'Google'], ['UiPath Assist', 'UiPath'],
    ['Bedrock Agent - Claims', 'AWS Bedrock'], ['Azure Foundry - Research', 'Azure'],
  ].map(([displayName, provider], i) => ({ displayName, provider, displayStatus: 'Unrevised', agentsUsageCount: 0, projectsUsageCount: 0, genericId: `demo-x${i}` })) },
  'inventory-models': { total: 43, rows: ['gpt-4o', 'gpt-4o-mini', 'claude-sonnet-4-5', 'claude-haiku-4-5', 'gemini-2.5-pro', 'llama-3.3-70b', 'mistral-large-2', 'deepseek-v3']
    .map((displayName, i) => ({ displayName, provider: 'Various', displayStatus: 'Active', agentsUsageCount: 40 - i * 4, projectsUsageCount: 9 - i, genericId: `demo-m${i}` })) },
  'inventory-tools': { total: 96, rows: ['web-search', 'sql-query', 'send-email', 'file-write', 'calendar', 'jira-create']
    .map((displayName, i) => ({ displayName, provider: 'Internal', displayStatus: 'Active', agentsUsageCount: 22 - i * 3, projectsUsageCount: 6 - i, genericId: `demo-tl${i}` })) },
  'cloud-ai-platform': { total: 1240, rows: (() => {
    const r = rng(120455)
    const cast = [
      ['Claude for Google Workspace', 'Google', 'GrantAdded', 'maya.chen@qevel.com', true, 4300],
      ['ChatGPT Slack Connector', 'Slack', 'ScopeExpanded', 'raj.patel@qevel.com', true, 9100],
      ['Perplexity Drive Reader', 'Google', 'GrantAdded', 'dan.brooks@qevel.com', true, 12800],
      ['Gemini for Sheets', 'Google', 'GrantAdded', 'lena.novak@qevel.com', true, 16000],
      ['Notion AI Sync', 'Notion', 'GrantAdded', 'aya.tanaka@qevel.com', true, 26000],
      ['Grammarly', 'Google', 'GrantAdded', 'ana.kovac@qevel.com', false, 20000],
      ['Salesloft', 'Microsoft', 'GrantAdded', 'jack.reid@qevel.com', false, 31000],
      ['Cursor Repo Access', 'GitHub', 'ScopeExpanded', 'eli.fromm@qevel.com', true, 5400],
      ['Copilot for Outlook', 'Microsoft', 'GrantAdded', 'grace.wu@qevel.com', true, 18200],
    ].map(([appName, providerType, operation, userIdentifier, isAIService, mins], i) => ({
      id: `demo-g${i}`, appName, providerType, operation, userIdentifier, isAIService, occurredAt: ago(mins),
    }))
    const apps = ['Claude for Google Workspace', 'ChatGPT Slack Connector', 'Gemini for Sheets', 'Notion AI Sync',
      'Cursor Repo Access', 'Copilot for Outlook', 'Perplexity Drive Reader']
    for (let i = 0; i < 60; i += 1) {
      cast.push({
        id: `demo-gg${i}`, appName: pick(r, apps), providerType: pick(r, ['Google', 'Microsoft', 'Slack', 'Notion', 'GitHub']),
        operation: r() > 0.8 ? 'ScopeExpanded' : 'GrantAdded', userIdentifier: pick(r, EMAILS),
        isAIService: true, occurredAt: ago(Math.floor(r() * 40000) + 200),
      })
    }
    return cast
  })() },
  users: { rows: users, total: DIRECTORY_TOTAL },
  'cost-users': { total: 2870, rows: costUsers },
  'cost-agents': { total: 1850, rows: [
    ['Support Triage', 148381, 0], ['Contract Reviewer', 62104, 98], ['Sales Research', 41108, 91],
    ['Meeting Summaries', 28904, 99], ['RFP Assistant', 17203, 95], ['Nightly Sync', 8904, 0],
    ['HR Onboarding', 6402, 99], ['Churn Predictor', 3108, 88], ['Invoice Matcher', 2410, 97],
    ['SecOps Copilot', 1880, 94],
  ].map(([agentName, totalExecutions, successRate], i) => ({
    agentName, totalExecutions, successRate, failureCount: Math.round(totalExecutions * (100 - successRate) / 100),
    totalCost: Math.round(totalExecutions * 0.06), uniqueUsers: 620 - i * 54, avgDuration: 900 + i * 120, isTemporary: false,
  })) },
  'cost-models': { rows: [
    ['gpt-4o', 'OpenAI', 482100, 97, 21405.5, 612000000, 84000000],
    ['claude-sonnet-4-5', 'Anthropic', 398000, 99, 18802.2, 521000000, 91000000],
    ['gemini-2.5-pro', 'Google', 214000, 96, 7641.1, 308000000, 42000000],
    ['gpt-4o-mini', 'OpenAI', 1226000, 98, 5884.4, 2104000000, 220000000],
    ['claude-haiku-4-5', 'Anthropic', 881000, 99, 4027.5, 1509000000, 163000000],
    ['llama-3.3-70b', 'Meta', 98000, 92, 2386.6, 182000000, 21000000],
    ['mistral-large-2', 'Mistral', 26000, 95, 962.2, 49000000, 6100000],
    ['deepseek-v3', 'DeepSeek', 41000, 90, 843.3, 81000000, 12000000],
  ].map(([modelName, aiProviderType, totalExecutions, successRate, totalCost, totalInputTokens, totalOutputTokens]) => ({
    modelName, aiProviderType, totalExecutions, successRate,
    failureCount: Math.round(totalExecutions * (100 - successRate) / 100),
    totalCost, avgCost: +(totalCost / totalExecutions).toFixed(4), totalInputTokens, totalOutputTokens,
  })) },
  'cost-tools': { rows: [
    ['web-search', 84200, 99, 240], ['claude-code-mcp', 61100, 97, 480], ['sql-query', 48900, 98, 130],
    ['github-mcp', 31400, 96, 350], ['slack-mcp', 17200, 99, 210], ['send-email', 9400, 99, 160],
    ['filesystem-mcp', 6100, 94, 90], ['postman-collections', 4800, 52, 310],
  ].map(([toolName, totalExecutions, successRate, avgDuration], i) => ({
    toolName, mcpServerId: /mcp|postman/.test(toolName) ? `demo-srv-${i}` : null, totalExecutions, successRate,
    failureCount: Math.round(totalExecutions * (100 - successRate) / 100), avgDuration,
    uniqueAgents: 9 - (i % 4), uniqueUsers: 1400 - i * 140, totalCost: 0, avgCost: 0,
  })) },
  'budget-evaluations': { rows: [
    ['Tenant guardrail', 'Tenant', 'Monthly', 48910, 62000, 80, 'Counted', 12000],
    ['Engineering monthly', 'Project', 'Monthly', 21400, 24000, 80, 'Warning', 12000],
    ['Support Triage agent cap', 'Pipeline', 'Weekly', 8120, 6500, 80, 'Blocked', 3000],
    ['R&D experiments', 'Project', 'Quarterly', 28480, 32000, 85, 'Warning', 46000],
    ['Marketing monthly', 'Project', 'Monthly', 6210, 14000, 80, 'Counted', 12000],
    ['Sales enablement', 'Project', 'Monthly', 4130, 11000, 80, 'Counted', 12000],
    ['Data platform', 'Project', 'Monthly', 12980, 15000, 85, 'Warning', 12000],
  ].map(([budgetName, level, period, spent, limit, thresholdPercent, result, resetMins]) => ({
    budgetName, level, period, spent, limit, percentUsed: Math.round((spent / limit) * 100), thresholdPercent, result,
    resetsAt: hence(resetMins),
  })) },
  'budget-spend-chart': { rows: Array.from({ length: 14 }, (_, i) => {
    const day = 13 - i
    const d = new Date(Date.now() - day * 86400000)
    const dip = d.getDay() === 0 || d.getDay() === 6 ? 0.35 : 1
    const counted = Math.round((4200 + (13 - day) * 220) * dip)
    return {
      date: d.toISOString().slice(0, 10),
      counted, warning: day < 5 ? Math.round(counted * 0.18) : 0, blocked: day === 1 || day === 3 ? 460 : 0,
    }
  }) },
  'gateway-monitoring': { total: GATEWAY_TOTAL, rows: gatewayRows },
  'dlp-violations': { total: 3184, rows: dlpRows },
  'security-violations': { total: 942, rows: secRows },
  'responsible-ai-violations': { total: 261, rows: raiRows },
  'agent-constraint-enforcement': { total: 1420, rows: Array.from({ length: 24 }, (_, i) => ({
    id: `demo-c${i}`, timestamp: ago(200 + i * 700), action: i % 3 ? 'Audited' : 'Blocked',
    toolName: ['web-search', 'file-write', 'sql-query', 'send-email'][i % 4],
    agentName: ['Support Triage', 'Sales Research', 'SecOps Copilot'][i % 3],
  })) },
  'constraint-rules': { rows: ['No file writes outside workspace', 'SQL read-only', 'Block outbound PII', 'Tool allowlist per project', 'No email without approval', 'Rate-limit external calls']
    .map((name, i) => ({ id: `demo-cr${i}`, name, isActive: true })) },
  'mcp-tools': { rows: [
    ['claude-code-mcp', 'Anthropic', 'https://mcp.claude.ai/sse', 'Engineering', true, true, 60000],
    ['playwright-mcp', 'Microsoft', 'https://mcp.qevel.internal/playwright', 'QA', true, false, 30000],
    ['postman-collections', 'Postman', 'https://mcp.postman.com', 'Platform', false, false, 12000],
    ['github-mcp', 'GitHub', 'https://mcp.github.com/copilot', 'Engineering', true, true, 45000],
    ['slack-mcp', 'Slack', 'https://mcp.slack.com', 'Ops', true, false, 22000],
    ['filesystem-mcp', 'Community', 'stdio://filesystem', 'Engineering', false, false, 8000],
    ['jira-mcp', 'Atlassian', 'https://mcp.atlassian.com', 'Delivery', true, true, 17000],
    ['snowflake-mcp', 'Snowflake', 'https://mcp.snowflake.com', 'Data', false, false, 9000],
  ].map(([name, provider, apiEndpoint, projectName, routeThroughACC, useJwtForwarding, mins], i) => ({
    id: `demo-t${i}`, name, toolType: 'Mcp', provider, apiEndpoint, projectName, routeThroughACC, useJwtForwarding, createdAt: ago(mins),
  })) },
  'mcp-request-log': { total: 184730, rows: Array.from({ length: 140 }, (_, i) => {
    const assetName = ['claude-code-mcp', 'playwright-mcp', 'postman-collections', 'github-mcp', 'slack-mcp', 'filesystem-mcp', 'jira-mcp', 'snowflake-mcp'][i % 8]
    // postman-collections carries the failure story — it is one of the unrouted.
    const failed = assetName === 'postman-collections' ? i % 2 === 0 : i % 12 === 7
    return {
      startTime: ago(30 + i * 160), gatewayName: 'mcp-core', requestMethod: i % 3 ? 'tools/call' : 'tools/list',
      requestType: 'JsonRpc', assetName, status: failed ? 'Failed' : 'Success', durationMs: 120 + i * 35,
      userId: EMAILS[(i * 5) % EMAILS.length],
    }
  }) },
}

// The estate size for the fabricated tenant. Coverage is observed ÷ estate and
// no API supplies the denominator, so the demo carries its own — otherwise the
// headline averages the one surface that happens to be self-measuring.
export const DEMO_DENOMINATORS = { devices: DEVICE_TOTAL, users: DIRECTORY_TOTAL }

// Result shaped like loadAllFeeds emits, plus demo:true so callers can label it.
export function demoResult(feedId) {
  const d = DEMO[feedId]
  return d ? { status: 'ok', count: d.rows.length, total: d.total ?? null, rows: d.rows, demo: true } : null
}

// The server-side daily usage series (/v1/ShadowAiEvents/analytics/
// usage-over-time) has no feed-catalog entry — it arrives through a page's
// `extra` fetch — so its demo twin is exported separately. Thirty days,
// growing adoption, weekend dips, at tenant scale.
export const DEMO_USAGE = Array.from({ length: 30 }, (_, i) => {
  const day = 29 - i
  const d = new Date(Date.now() - day * 86400000)
  const dip = d.getDay() === 0 || d.getDay() === 6 ? 0.3 : 1
  const growth = 1 + (29 - day) * 0.045
  return {
    date: d.toISOString().slice(0, 10),
    eventCount: Math.round(19600 * growth * dip),
    uniqueUsers: Math.round(1180 * growth * dip),
    uniqueApplications: Math.min(APPS.length, 14 + Math.floor((29 - day) / 3)),
  }
})
