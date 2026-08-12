import { Link, useNavigate } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import Kpi from '../../components/Kpi'
import AppIcon, { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince } from '../../lib/useDashboardFeeds'
import { userOf } from '../../lib/findings'

const nf = new Intl.NumberFormat()
const FEEDS = ['browser-events', 'users', 'cloud-ai-platform',
  'dlp-violations', 'security-violations', 'responsible-ai-violations', 'cost-users']

const ago = (iso) => {
  const d = daysSince(iso)
  if (d == null) return '—'
  return d === 0 ? 'today' : `${d}d ago`
}

const userHref = (email) => `/insights/ai-discovery/user/${encodeURIComponent(email)}`

// Additive risk points, each traceable to a feed observation. Printed on the
// row (as factor chips) and in the tooltip, so the number can be interrogated.
function riskOf(p) {
  const factors = []
  if (p.findings) factors.push({ label: `${p.findings} violation${p.findings === 1 ? '' : 's'}`, pts: Math.min(36, p.findings * 12) })
  if (p.grants) factors.push({ label: `${p.grants} OAuth grant${p.grants === 1 ? '' : 's'}`, pts: Math.min(16, p.grants * 8) })
  if (p.blocked) factors.push({ label: `${p.blocked} blocked`, pts: Math.min(15, p.blocked * 3) })
  if (p.deactivated) factors.push({ label: 'deactivated, still active', pts: 25 })
  if (p.staleAdmin) factors.push({ label: 'inactive admin', pts: 10 })
  if (p.apps.size >= 5) factors.push({ label: `${p.apps.size} apps`, pts: 5 })
  return { score: Math.min(100, factors.reduce((n, f) => n + f.pts, 0)), factors }
}
// The register is a leaderboard, not the directory. Named once so the panel
// header, the slice and the footer count can never drift apart.
const REGISTER_CAP = 25

const tierOf = (score) => score >= 50 ? { label: 'High', dot: 'bg-red-500', text: 'text-red-600', fill: '#ef4444' }
  : score >= 25 ? { label: 'Elevated', dot: 'bg-amber-400', text: 'text-amber-600', fill: '#f59e0b' }
  : { label: 'Low', dot: 'bg-emerald-400', text: 'text-emerald-600', fill: '#10b981' }

// Breadth (apps used) vs depth (event volume), split at the medians — the
// quadrant view that separates power users from samplers at a glance.
function Quadrant({ profiles, onOpen }) {
  const W = 640, H = 300, pad = { l: 46, r: 16, t: 18, b: 34 }
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b
  const maxX = Math.max(...profiles.map((p) => p.apps.size), 1)
  const maxY = Math.max(...profiles.map((p) => p.events), 1)
  const median = (arr) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }
  const mx = median(profiles.map((p) => p.apps.size))
  const my = median(profiles.map((p) => p.events))
  const x = (v) => pad.l + (v / maxX) * iw
  const y = (v) => pad.t + ih - (v / maxY) * ih
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Breadth vs depth quadrant of AI users">
      {/* median split lines */}
      <line x1={x(mx)} x2={x(mx)} y1={pad.t} y2={pad.t + ih} stroke="#e2e8f0" strokeDasharray="4 4" />
      <line x1={pad.l} x2={pad.l + iw} y1={y(my)} y2={y(my)} stroke="#e2e8f0" strokeDasharray="4 4" />
      {/* axes */}
      <line x1={pad.l} x2={pad.l + iw} y1={pad.t + ih} y2={pad.t + ih} stroke="#cbd5e1" />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={pad.t + ih} stroke="#cbd5e1" />
      <text x={pad.l + iw / 2} y={H - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">apps used →</text>
      <text x={12} y={pad.t + ih / 2} transform={`rotate(-90 12 ${pad.t + ih / 2})`} textAnchor="middle" className="fill-slate-400 text-[10px]">events →</text>
      {/* quadrant labels */}
      <text x={pad.l + 6} y={pad.t + 12} className="fill-slate-300 text-[10px] font-semibold uppercase tracking-wide">Focused · heavy</text>
      <text x={pad.l + iw - 6} y={pad.t + 12} textAnchor="end" className="fill-slate-300 text-[10px] font-semibold uppercase tracking-wide">Power users</text>
      <text x={pad.l + 6} y={pad.t + ih - 8} className="fill-slate-300 text-[10px] font-semibold uppercase tracking-wide">Light touch</text>
      <text x={pad.l + iw - 6} y={pad.t + ih - 8} textAnchor="end" className="fill-slate-300 text-[10px] font-semibold uppercase tracking-wide">Samplers</text>
      {profiles.map((p) => (
        <circle key={p.email} cx={x(p.apps.size)} cy={y(p.events)} r={p.deactivated ? 7 : 5.5}
          fill={tierOf(p.risk.score).fill} fillOpacity="0.75" stroke="white" strokeWidth="1.5"
          className="cursor-pointer" onClick={() => onOpen(p.email)}>
          <title>{`${p.name} — ${p.apps.size} apps, ${p.events} events, risk ${p.risk.score}${p.deactivated ? ' (deactivated account)' : ''}`}</title>
        </circle>
      ))}
    </svg>
  )
}

// Who runs what: event intensity for the top users × top apps. The densest
// corner of the estate on one card.
function Heatmap({ profiles, apps, cell, eventDomains }) {
  const max = Math.max(...profiles.flatMap((p) => apps.map((a) => cell(p, a))), 1)
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-separate" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th className="w-36" />
            {apps.map((a) => (
              <th key={a} className="pb-1">
                <Link to={`/insights/ai-discovery/${encodeURIComponent(a)}`} title={`Open ${a}`} className="flex flex-col items-center gap-1">
                  <AppIcon name={a} domain={appDomain(a, eventDomains)} className="h-6 w-6" />
                  <span className="max-w-14 truncate text-[9px] font-medium text-slate-400">{a}</span>
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {profiles.map((p) => (
            <tr key={p.email}>
              <td className="pr-2">
                <Link to={userHref(p.email)} className="block max-w-36 truncate text-right text-xs text-slate-600 hover:text-indigo-600" title={p.email}>{p.name}</Link>
              </td>
              {apps.map((a) => {
                const v = cell(p, a)
                return (
                  <td key={a} className="h-7 rounded" title={`${p.name} × ${a}: ${v} event${v === 1 ? '' : 's'}`}
                    style={{ background: v ? `rgba(79, 70, 229, ${0.12 + 0.75 * (v / max)})` : '#f8fafc' }}>
                    {v > 0 && <div className="text-center text-[10px] font-medium tabular-nums" style={{ color: v / max > 0.55 ? 'white' : '#475569' }}>{v}</div>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The user-side risk view: who concentrates risk, who is broad vs deep, and
// which deactivated accounts are still moving — the estate cut by identity
// rather than by app.
export default function UserRiskBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const navigate = useNavigate()

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const directory = new Map(rowsOf(results['users']).map((u) => [u.email, u]))

  // One profile per identity seen in the estate (events or grants).
  const byEmail = new Map()
  const profileFor = (email) => {
    if (!byEmail.has(email)) byEmail.set(email, { email, events: 0, blocked: 0, apps: new Set(), perApp: new Map(), lastSeen: null, grants: 0, findings: 0 })
    return byEmail.get(email)
  }
  for (const e of events) {
    if (!e.userEmail) continue
    const p = profileFor(e.userEmail)
    p.events += 1
    if (/block|deny/i.test(String(e.actionTaken || ''))) p.blocked += 1
    if (e.sourceApplication) {
      p.apps.add(e.sourceApplication)
      p.perApp.set(e.sourceApplication, (p.perApp.get(e.sourceApplication) || 0) + 1)
    }
    if (!p.lastSeen || new Date(e.timestamp) > new Date(p.lastSeen)) p.lastSeen = e.timestamp
  }
  for (const g of rowsOf(results['cloud-ai-platform'])) {
    if (!g.isAIService || !g.userIdentifier) continue
    profileFor(g.userIdentifier).grants += 1
  }
  for (const id of ['dlp-violations', 'security-violations', 'responsible-ai-violations']) {
    for (const r of rowsOf(results[id])) {
      const email = userOf(r)
      if (email) profileFor(email).findings += 1
    }
  }

  const profiles = [...byEmail.values()].map((p) => {
    const person = directory.get(p.email)
    const admin = person && /admin/i.test(JSON.stringify(person.roles ?? ''))
    const enriched = {
      ...p,
      name: person ? `${person.firstName} ${person.lastName}` : p.email,
      deactivated: person?.isActive === false && p.events > 0,
      staleAdmin: Boolean(admin && (!person?.lastLogin || daysSince(person.lastLogin) > 30)),
    }
    enriched.risk = riskOf(enriched)
    return enriched
  }).sort((a, b) => b.risk.score - a.risk.score || b.events - a.events)

  const high = profiles.filter((p) => p.risk.score >= 50)
  const former = profiles.filter((p) => p.deactivated)
  const grantHolders = profiles.filter((p) => p.grants > 0)
  const totalFindings = profiles.reduce((n, p) => n + p.findings, 0)

  // Heatmap slice: busiest apps × busiest users.
  const topApps = [...events.reduce((m, e) => {
    if (e.sourceApplication) m.set(e.sourceApplication, (m.get(e.sourceApplication) || 0) + 1)
    return m
  }, new Map())].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name)
  const topProfiles = [...profiles].sort((a, b) => b.events - a.events).slice(0, 10)

  return (
    <BetaShell betaId="user-risk" provenanceId="user-risk" hook={hook}
      title="Security · User Risk"
      subtitle="The estate cut by identity — who concentrates risk, who is broad versus deep, and which deactivated accounts are still moving.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Identities in the AI estate" value={nf.format(profiles.length)} sub="seen in events or grants" />
        <Kpi label="High risk" value={nf.format(high.length)} tone={high.length ? 'bad' : 'ok'} sub="risk score ≥ 50 (formula on each row)" />
        <Kpi label="Former-employee activity" value={nf.format(former.length)} tone={former.length ? 'bad' : 'ok'} sub="deactivated accounts with events" />
        <Kpi label="OAuth token holders" value={nf.format(grantHolders.length)} tone={grantHolders.length ? 'warn' : undefined} sub="users who granted AI services access" />
        <Kpi label="Violations naming users" value={nf.format(totalFindings)} tone={totalFindings ? 'warn' : 'ok'} sub="across DLP / security / RAI windows" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-5">
        <Panel title="Breadth vs depth" className="lg:col-span-3"
          sub="Apps used (breadth) against event volume (depth), split at the medians. Click a dot to open the user.">
          {profiles.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">No identities in the loaded windows.</div>
          ) : (
            <div className="mt-2">
              <Quadrant profiles={profiles} onOpen={(email) => navigate(userHref(email))} />
              <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-500">
                {[['High', 'bg-red-500'], ['Elevated', 'bg-amber-400'], ['Low', 'bg-emerald-400']].map(([label, cls]) => (
                  <span key={label} className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${cls}`} />{label} risk</span>
                ))}
                <span className="text-slate-400">Larger dots are deactivated accounts.</span>
              </div>
            </div>
          )}
        </Panel>

        <Panel title={`Former employees still active${former.length ? ` · ${former.length}` : ''}`} className="lg:col-span-2"
          sub="Deactivated directory accounts with AI traffic after deactivation — each is auto-queued in Remediation.">
          {former.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">No deactivated account has events in the loaded window.</div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {former.map((p) => (
                <Link key={p.email} to={userHref(p.email)}
                  className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50/50 px-3 py-2 transition-colors hover:border-red-200 hover:bg-red-50">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-[11px] font-bold text-red-700">
                    {p.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{p.name}</span>
                    <span className="block truncate text-[11px] text-slate-500">{[...p.apps].join(', ')} · {nf.format(p.events)} events · last {ago(p.lastSeen)}</span>
                  </span>
                  <span className="shrink-0 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">Deactivated</span>
                </Link>
              ))}
              <Link to="/insights/remediation" className="block pt-1 text-xs font-semibold text-indigo-600 hover:underline">Track in Remediation →</Link>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="App × user intensity" className="mb-4"
        sub="Events for the busiest users against the busiest apps. Column headers open the app, row labels open the user.">
        {topProfiles.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">No events to map.</div>
        ) : (
          <Heatmap profiles={topProfiles} apps={topApps} eventDomains={eventDomains}
            cell={(p, a) => p.perApp.get(a) || 0} />
        )}
      </Panel>

      <Panel title="Risk register" className="mb-1"
        sub={profiles.length > REGISTER_CAP
          ? `The ${REGISTER_CAP} highest-risk of ${profiles.length.toLocaleString()} identities — each factor traces to a feed observation and is listed on the row.`
          : 'Every identity, ranked by additive risk points — each factor traces to a feed observation and is listed on the row.'}>
        {profiles.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">Nothing to rank.</div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-semibold">User</th>
                  <th className="px-3 py-2 font-semibold">Risk</th>
                  <th className="px-3 py-2 font-semibold">Factors</th>
                  <th className="px-3 py-2 font-semibold">Apps</th>
                  <th className="px-3 py-2 font-semibold">Events</th>
                  <th className="px-3 py-2 font-semibold">Last Seen</th>
                </tr>
              </thead>
              <tbody>
                {profiles.slice(0, REGISTER_CAP).map((p) => {
                  const tier = tierOf(p.risk.score)
                  return (
                    <tr key={p.email} onClick={() => navigate(userHref(p.email))}
                      className="cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">
                            {p.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800">{p.name}</div>
                            <div className="truncate text-[11px] text-slate-400">{p.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2" title={p.risk.factors.map((f) => `+${f.pts} ${f.label}`).join(' · ') || 'no risk factors observed'}>
                          <span className={`w-7 shrink-0 text-right font-semibold tabular-nums ${tier.text}`}>{p.risk.score}</span>
                          <div className="w-20"><Bar value={p.risk.score} max={100} className={p.risk.score >= 50 ? 'bg-red-500' : p.risk.score >= 25 ? 'bg-amber-400' : 'bg-emerald-400'} /></div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex max-w-72 flex-wrap gap-1">
                          {p.risk.factors.length === 0 && <span className="text-[11px] text-slate-300">none observed</span>}
                          {p.risk.factors.map((f) => (
                            <span key={f.label} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600" title={`+${f.pts} points`}>{f.label}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-600">{p.apps.size}</td>
                      <td className="px-3 py-2 tabular-nums text-slate-600">{nf.format(p.events)}</td>
                      <td className="px-3 py-2 text-xs text-slate-500">{ago(p.lastSeen)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {profiles.length > REGISTER_CAP && <div className="pt-2 text-xs text-slate-400">{nf.format(profiles.length - REGISTER_CAP)} lower-risk identities are not listed. The quadrant and heatmap above plot the full set.</div>}
          </div>
        )}
        <GapNote>
          Risk points are a Discovery heuristic over one loaded page per feed — a ranking aid, not a measurement. Violations are matched to users by email string because the violation feeds' field names are unconfirmed; identity flags come from the one directory page the run fetched, so a user the estate saw but that page did not return carries no directory detail.
        </GapNote>
      </Panel>
    </BetaShell>
  )
}
