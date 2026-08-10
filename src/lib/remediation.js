// The remediation layer: a queue of actionable findings derived from the
// feeds, with a locally-persisted status per item. The queue itself is always
// re-derived from the data — nothing is "sent" to it — so it cannot drift
// from what the feeds actually show. Statuses, notes, and timestamps are
// local annotations (same stance as appActions): Airia exposes no
// case-management endpoint in any captured feed, and pretending otherwise
// would be a lie the UI can't back.
import { useEffect, useState } from 'react'
import { rowsOf, daysSince } from './useDashboardFeeds'
import { whenOf, severityOf, summaryOf, userOf, rowMentions, sevRank } from './findings'
import { classifyApp, tierMeta } from './sanctions'

const KEY = 'discovery.remediation'
const EVENT = 'airia:remediation'

export const STATUSES = [
  { id: 'open', label: 'Open', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { id: 'acknowledged', label: 'Acknowledged', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  { id: 'in_progress', label: 'In progress', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  { id: 'resolved', label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  { id: 'dismissed', label: 'Dismissed', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
]
export const statusMeta = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0]

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const write = (all) => {
  try { Object.keys(all).length ? localStorage.setItem(KEY, JSON.stringify(all)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT))
}

// Setting an item back to open removes its record — open is the derived
// default, so storing it would just be clutter that survives a re-derive.
export function setRemediation(key, patch) {
  const all = read()
  const next = { status: 'open', ...all[key], ...patch, at: new Date().toISOString() }
  if (next.status === 'open' && !next.note) delete all[key]
  else all[key] = next
  write(all)
}

export const clearRemediation = () => write({})

export function useRemediation() {
  const [state, setState] = useState(read)
  useEffect(() => {
    const f = () => setState(read())
    window.addEventListener(EVENT, f)
    return () => window.removeEventListener(EVENT, f)
  }, [])
  return state
}

export const remediationFor = (state, key) => state[key] || { status: 'open' }
export const remediationCount = (state) => Object.keys(state).length

// ---- Queue derivation ---------------------------------------------------
// Everything below turns feed results into remediation items. Each item type
// states which feed it came from and what action would close it — and whether
// that action has a wired endpoint (almost none do; the gap is the point).

const VIOLATION_FEEDS = [
  ['dlp-violations', 'DLP violation', 'Privacy'],
  ['security-violations', 'Security violation', 'Security'],
  ['responsible-ai-violations', 'Responsible AI violation', 'Privacy'],
]

// Match a violation row to an app from the observed estate, for drill links.
const appForRow = (row, apps) => apps.find((a) => rowMentions(row, a.name, a.domain))?.name || null

const normLoose = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

export function deriveRemediationItems(results, { apps = [], sanctions = {} } = {}) {
  const items = []

  // 1. Violations across the three policy feeds.
  for (const [feedId, kind, persona] of VIOLATION_FEEDS) {
    rowsOf(results[feedId]).forEach((r, i) => {
      items.push({
        key: `vio|${feedId}|${r.id ?? i}`,
        type: 'violation', kind, persona,
        severity: severityOf(r) || 'High',
        title: summaryOf(r),
        detail: typeof r.description === 'string' ? r.description : null,
        user: userOf(r), app: appForRow(r, apps), when: whenOf(r),
        source: feedId,
        suggested: 'Confirm with the user; block the destination if it recurs.',
      })
    })
  }

  // 2. Identity hygiene from the directory + event overlay.
  const directory = rowsOf(results['users'])
  const eventsByEmail = new Map()
  for (const e of rowsOf(results['browser-events'])) {
    if (!e.userEmail) continue
    const r = eventsByEmail.get(e.userEmail) || { count: 0, last: null, apps: new Set() }
    r.count += 1
    if (e.sourceApplication) r.apps.add(e.sourceApplication)
    if (!r.last || new Date(e.timestamp) > new Date(r.last)) r.last = e.timestamp
    eventsByEmail.set(e.userEmail, r)
  }
  for (const u of directory) {
    const ev = eventsByEmail.get(u.email)
    if (u.isActive === false && ev?.count) {
      items.push({
        key: `identity|deactivated|${u.email}`,
        type: 'identity', kind: 'Former employee activity', persona: 'Security',
        severity: 'Critical',
        title: `${u.firstName} ${u.lastName} is deactivated but still generating AI traffic`,
        detail: `${ev.count} browser event${ev.count === 1 ? '' : 's'} across ${[...ev.apps].join(', ')} after deactivation.`,
        user: u.email, app: [...ev.apps][0] || null, when: ev.last,
        source: 'users + browser-events',
        suggested: 'Confirm offboarding actually cut access; revoke sessions and grants.',
      })
    }
    const admin = /admin/i.test(JSON.stringify(u.roles ?? ''))
    if (u.isActive !== false && admin && (!u.lastLogin || daysSince(u.lastLogin) > 30)) {
      items.push({
        key: `identity|stale-admin|${u.email}`,
        type: 'identity', kind: 'Inactive admin', persona: 'Security',
        severity: 'Medium',
        title: `${u.firstName} ${u.lastName} holds an admin role with no login in 30+ days`,
        detail: u.lastLogin ? `Last login ${daysSince(u.lastLogin)} days ago.` : 'Never logged in.',
        user: u.email, app: null, when: u.lastLogin,
        source: 'users',
        suggested: 'Downgrade the role or confirm the account is still needed.',
      })
    }
  }

  // 3. OAuth grants from AI services holding tokens to corporate data. These
  // are the one item type with a documented close action (the revoke route).
  for (const g of rowsOf(results['cloud-ai-platform'])) {
    if (!g.isAIService) continue
    items.push({
      key: `oauth|${g.appName}|${g.userIdentifier}`,
      type: 'oauth', kind: 'OAuth grant', persona: 'Security',
      severity: 'Medium',
      title: `${g.appName} holds a token granted by ${g.userIdentifier || 'an unknown user'}`,
      detail: `${g.operation || 'Grant'} on the ${g.providerType || '—'} platform.`,
      user: g.userIdentifier || null, app: appForRow(g, apps), when: g.occurredAt,
      grantApp: g.appName,
      source: 'cloud-ai-platform',
      suggested: 'Revoke the token unless the grant is sanctioned.',
    })
  }

  // 4. Agents paying for failure — executions with a 0% success rate.
  for (const a of rowsOf(results['cost-agents'])) {
    if (!((a.successRate === 0 || a.successRate === '0') && (a.totalExecutions || 0) > 0)) continue
    items.push({
      key: `agent|failing|${a.agentName}`,
      type: 'agent', kind: 'Failing agent', persona: 'Platform',
      severity: 'High',
      title: `${a.agentName} ran ${(a.totalExecutions || 0).toLocaleString()} times with a 0% success rate`,
      detail: a.totalCost ? `≈ $${Number(a.totalCost).toLocaleString()} spent over 30 days with zero successful outcomes.` : null,
      user: null, app: null, when: null,
      source: 'cost-agents',
      suggested: 'Pause the agent; fix or retire it.',
    })
  }

  // 5. MCP tools that bypass the gateway — no access control on the path.
  for (const t of rowsOf(results['mcp-tools'])) {
    if (t.routeThroughACC !== false) continue
    items.push({
      key: `mcp|unrouted|${t.name}`,
      type: 'mcp', kind: 'Unrouted MCP tool', persona: 'Platform',
      severity: 'Medium',
      title: `${t.name} connects directly, bypassing the MCP gateway`,
      detail: `${t.apiEndpoint || 'No endpoint recorded'} · owned by ${t.projectName || 'no project'}.`,
      user: null, app: null, when: t.createdAt,
      source: 'mcp-tools',
      suggested: 'Re-register the tool through the gateway so calls are logged and access-controlled.',
    })
  }

  // 6. Ungoverned AI apps — the shadow estate itself, classified by the same
  // rules as the Shadow vs Governed dashboard. A register entry (sanctioned /
  // blocked / diverted) addresses the finding, so registered apps don't queue.
  {
    const topApps = rowsOf(results['shadow-ai-top-apps'])
    const winByApp = new Map()
    for (const e of rowsOf(results['browser-events'])) {
      if (!e.sourceApplication) continue
      const r = winByApp.get(e.sourceApplication) || { events: 0, enforced: 0, last: null }
      r.events += 1
      if (/block|warn|deny|redirect/i.test(String(e.actionTaken || ''))) r.enforced += 1
      if (!r.last || new Date(e.timestamp) > new Date(r.last)) r.last = e.timestamp
      winByApp.set(e.sourceApplication, r)
    }
    const endpointNames = rowsOf(results['endpoint-apps']).map((a) => normLoose(a.name)).filter(Boolean)
    const aiGrants = rowsOf(results['cloud-ai-platform']).filter((g) => g.isAIService)
    const names = [...new Set([...topApps.map((a) => a.sourceApplication), ...winByApp.keys()])].filter(Boolean)
    for (const name of names) {
      if (sanctions[name]) continue
      const w = winByApp.get(name)
      const domain = apps.find((a) => a.name === name)?.domain || null
      const n = normLoose(name)
      const tier = classifyApp({
        sanction: null,
        enforcedShare: w?.events ? w.enforced / w.events : 0,
        onEndpoint: endpointNames.some((d) => d.includes(n) || n.includes(d)),
        hasGrant: aiGrants.some((g) => rowMentions(g, name, domain)),
      })
      if (tierMeta(tier).governed) continue
      const top = topApps.find((a) => a.sourceApplication === name)
      const weight = top?.eventCount ?? w?.events ?? 0
      const users = top?.uniqueUserCount ?? 0
      items.push({
        key: `shadow|${name}`,
        type: 'shadow', kind: 'Ungoverned AI app', persona: 'Security',
        severity: users >= 20 ? 'High' : 'Medium',
        title: `${name} carries ${weight.toLocaleString()} observed events with no governance`,
        detail: tier === 'visible'
          ? `${users.toLocaleString()} users. Visible to the endpoint agent or via OAuth, but no policy governs its traffic.`
          : `${users.toLocaleString()} users. Browser-monitored traffic only — no enforcement, no management surface.`,
        user: null, app: name, when: w?.last || null,
        source: 'shadow-ai-top-apps + browser-events',
        suggested: 'Block it, or divert users to a sanctioned alternative — both on Shadow vs Governed.',
      })
    }
  }

  // 7. Budgets past their threshold or blocking spend.
  for (const b of rowsOf(results['budget-evaluations'])) {
    const breached = /block/i.test(String(b.result || '')) || (b.percentUsed ?? 0) >= (b.thresholdPercent ?? 100)
    if (!breached) continue
    items.push({
      key: `budget|${b.budgetName}`,
      type: 'budget', kind: 'Budget breach', persona: 'FinOps',
      severity: /block/i.test(String(b.result || '')) ? 'High' : 'Medium',
      title: `${b.budgetName} is at ${b.percentUsed}% of its ${String(b.period || '').toLowerCase()} limit`,
      detail: `$${Number(b.spent ?? 0).toLocaleString()} of $${Number(b.limit ?? 0).toLocaleString()} · ${b.result}.`,
      user: null, app: null, when: null,
      source: 'budget-evaluations',
      suggested: /block/i.test(String(b.result || '')) ? 'Raise the limit or stop the spender — requests are being refused.' : 'Warn the owner before the limit blocks.',
    })
  }

  return items.sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || new Date(b.when || 0) - new Date(a.when || 0))
}

export const TYPE_LABELS = {
  violation: 'Violations', identity: 'Identity', oauth: 'OAuth grants',
  shadow: 'Shadow AI', agent: 'Agents', mcp: 'MCP', budget: 'Budgets',
}
