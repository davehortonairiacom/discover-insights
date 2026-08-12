import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import Kpi from '../../components/Kpi'
import AppIcon, { normApp as norm, domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, daysSince } from '../../lib/useDashboardFeeds'
import { rowMentions } from '../../lib/findings'
import { TIERS, tierMeta, classifyApp, useSanctions, setSanction, clearSanctions, sanctionFor, sanctionCount } from '../../lib/sanctions'

const nf = new Intl.NumberFormat()
const FEEDS = ['shadow-ai-top-apps', 'browser-events', 'endpoint-apps', 'cloud-ai-platform', 'gateway-monitoring', 'users']

const ago = (iso) => {
  const d = daysSince(iso)
  if (d == null) return '—'
  return d === 0 ? 'today' : `${d}d ago`
}

// Pick the sanctioned app a shadow app's users should be diverted to —
// mirrors the redirectMappings concept in Airia's browser policy.
function DivertSheet({ app, targets, eventDomains, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
        <h2 className="text-lg font-semibold text-slate-900">Divert {app.name}</h2>
        <p className="mt-1 text-sm text-slate-500">Send its users to a sanctioned alternative instead. Recorded locally — the browser policy's redirect mappings have no captured endpoint.</p>
        {targets.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            No app is sanctioned yet — sanction the approved one first, then divert the rest to it.
          </div>
        ) : (
          <div className="mt-4 space-y-1">
            {targets.map((t) => (
              <button key={t.name} onClick={() => { setSanction(app.name, 'diverted', { divertTo: t.name }); onClose() }}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50">
                <AppIcon name={t.name} domain={appDomain(t.name, eventDomains)} className="h-7 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-800">{t.name}</span>
                  <span className="block truncate text-[11px] text-slate-400">{t.category || 'Sanctioned'}{t.category && app.category === t.category ? ' · same category' : ''}</span>
                </span>
                <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Sanctioned</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// The CISO's split: how much of the observed AI estate is governed, how much
// runs in the shadows — and the levers (sanction / block / divert) that move
// the number. The percentage recomputes live as the register changes.
export default function ShadowGovernedBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const sanctions = useSanctions()
  const navigate = useNavigate()
  const [divertFor, setDivertFor] = useState(null)

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const topApps = rowsOf(results['shadow-ai-top-apps'])
  const endpointApps = rowsOf(results['endpoint-apps'])
  const grants = rowsOf(results['cloud-ai-platform']).filter((g) => g.isAIService)

  // Window activity per app — enforcement is inferred from what the loaded
  // events show policy actually doing.
  const win = new Map()
  for (const e of events) {
    if (!e.sourceApplication) continue
    const r = win.get(e.sourceApplication) || { events: 0, enforced: 0, lastSeen: null }
    r.events += 1
    if (/block|warn|deny|redirect/i.test(String(e.actionTaken || ''))) r.enforced += 1
    if (!r.lastSeen || new Date(e.timestamp) > new Date(r.lastSeen)) r.lastSeen = e.timestamp
    win.set(e.sourceApplication, r)
  }

  const epFor = (name) => endpointApps.find((a) => { const d = norm(a.name); const n = norm(name); return d && n && (d.includes(n) || n.includes(d)) })

  // The estate: every app the surfaces observed, weighted by the server's
  // top-apps aggregation where it has one (all-time), else the window count.
  const names = [...new Set([...topApps.map((a) => a.sourceApplication), ...win.keys()])].filter(Boolean)
  const estate = names.map((name) => {
    const top = topApps.find((a) => a.sourceApplication === name)
    const w = win.get(name)
    const ep = epFor(name)
    const domain = appDomain(name, eventDomains)
    const sanction = sanctionFor(sanctions, name)
    const enforcedShare = w?.events ? w.enforced / w.events : 0
    const tier = classifyApp({ sanction, enforcedShare, onEndpoint: Boolean(ep), hasGrant: grants.some((g) => rowMentions(g, name, domain)) })
    return {
      name, domain, sanction, tier,
      weight: top?.eventCount ?? w?.events ?? 0,
      users: top?.uniqueUserCount ?? 0,
      winEvents: w?.events ?? 0, enforced: w?.enforced ?? 0, enforcedShare,
      lastSeen: w?.lastSeen ?? null,
      onEndpoint: Boolean(ep), category: ep?.type || null,
      hasGrant: grants.some((g) => rowMentions(g, name, domain)),
    }
  }).sort((a, b) => b.weight - a.weight)

  const totalWeight = estate.reduce((n, a) => n + a.weight, 0)
  const governed = estate.filter((a) => tierMeta(a.tier).governed)
  const unmanaged = estate.filter((a) => !tierMeta(a.tier).governed)
  const governedWeight = governed.reduce((n, a) => n + a.weight, 0)
  const pct = totalWeight ? Math.round((governedWeight / totalWeight) * 100) : null
  const unmanagedPairs = unmanaged.reduce((n, a) => n + a.users, 0)
  const enforcedEvents = estate.reduce((n, a) => n + a.enforced, 0)

  const byTier = TIERS.map((t) => {
    const apps = estate.filter((a) => a.tier === t.id)
    return { ...t, apps: apps.length, weight: apps.reduce((n, a) => n + a.weight, 0) }
  })

  const gatewayTotal = popOf(results['gateway-monitoring'])
  const gatewayModels = new Set(rowsOf(results['gateway-monitoring']).map((r) => r.requestModel).filter(Boolean)).size

  const divertTargets = estate.filter((a) => a.tier === 'sanctioned')
  const registered = estate.filter((a) => a.sanction)
  const pctTone = pct == null ? undefined : pct >= 70 ? 'ok' : pct >= 35 ? 'warn' : 'bad'
  const btn = 'rounded-md px-2 py-1 text-[11px] font-semibold ring-1 transition-colors'

  return (
    <BetaShell betaId="shadow-governed" provenanceId="shadow-governed" hook={hook}
      title="Security · Shadow vs Governed"
      subtitle="How much of the observed AI estate is governed, how much runs in the shadows — and the levers that move the number.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Governed share" value={pct != null ? `${pct}%` : '—'} tone={pctTone}
          sub={totalWeight ? `${nf.format(governedWeight)} of ${nf.format(totalWeight)} observed events` : 'no observed traffic'}
          hint="Traffic-weighted: events to sanctioned, diverted, blocked, or policy-enforced apps, over all observed events. Weights from the server's top-apps aggregation." />
        <Kpi label="Unmanaged apps" value={nf.format(unmanaged.length)} tone={unmanaged.length ? 'bad' : 'ok'}
          sub={`of ${nf.format(estate.length)} observed — shadow or visible-only`} />
        <Kpi label="Users on unmanaged AI" value={nf.format(unmanagedPairs)} tone={unmanagedPairs ? 'warn' : 'ok'}
          sub="app-user pairs (one user can count per app)" />
        <Kpi label="Policy actions in window" value={nf.format(enforcedEvents)} sub="events blocked, warned, or redirected" />
        <Kpi label="Governed backbone" value={gatewayTotal != null ? nf.format(gatewayTotal) : '—'}
          sub={`gateway requests · ${nf.format(gatewayModels)} models on the sanctioned path`}
          hint="/v1/Feed/gateway/v2 — model traffic that already flows through Airia's gateway. The governed path exists; the ladder below shows what routes around it." />
      </div>

      <Panel title="The split" className="mb-4"
        sub="Every observed event, colored by the governance tier of the app it went to. Sanction, block, or divert below and watch the share move.">
        <div className="mt-4 flex h-7 w-full overflow-hidden rounded-lg" role="img" aria-label="Governed vs shadow traffic split">
          {byTier.map((t) => t.weight > 0 && (
            <div key={t.id} style={{ background: t.color, flexGrow: t.weight, flexBasis: 8 }}
              title={`${t.label}: ${t.apps} app${t.apps === 1 ? '' : 's'} · ${nf.format(t.weight)} events (${totalWeight ? Math.round((t.weight / totalWeight) * 100) : 0}%)`} />
          ))}
          {totalWeight === 0 && <div className="w-full bg-slate-100" />}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {byTier.map((t) => (
            <span key={t.id} className={`inline-flex items-center gap-1.5 text-[11px] ${t.apps ? 'text-slate-600' : 'text-slate-300'}`} title={t.desc}>
              <span className="h-2 w-2 rounded-sm" style={{ background: t.color, opacity: t.apps ? 1 : 0.3 }} />
              {t.label} · {t.apps} app{t.apps === 1 ? '' : 's'}{t.weight > 0 && totalWeight ? ` · ${Math.round((t.weight / totalWeight) * 100)}%` : ''}
            </span>
          ))}
        </div>
        <div className="mt-2 text-[11px] text-slate-400">
          By apps: {nf.format(governed.length)} of {nf.format(estate.length)} governed. Tier rules, in order: register state (sanctioned / diverted / blocked) → policy acted on ≥50% of window traffic → endpoint or OAuth visibility → shadow.
        </div>
      </Panel>

      <Panel title={`Governance ladder · ${estate.length} apps`} className="mb-4"
        sub="Every observed app and its tier. Sanction the approved ones, block or divert the rest; Undo reverses. Rows open the app's full report.">
        {estate.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">No apps observed in the loaded windows.</div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Application</th>
                  <th className="px-3 py-2 font-semibold">Governance</th>
                  <th className="px-3 py-2 font-semibold">Events</th>
                  <th className="px-3 py-2 font-semibold">Users</th>
                  <th className="px-3 py-2 font-semibold">Signals</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {estate.map((a) => {
                  const t = tierMeta(a.tier)
                  return (
                    <tr key={a.name} onClick={() => navigate(`/insights/ai-discovery/${encodeURIComponent(a.name)}`)}
                      className="cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2.5">
                          <AppIcon name={a.name} domain={a.domain} className="h-7 w-7" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800">{a.name}</div>
                            <div className="truncate text-[11px] text-slate-400">{a.category || a.domain || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${t.chip}`} title={t.desc}>{t.label}</span>
                        {a.sanction?.divertTo && <span className="ml-1 text-[11px] text-slate-500">→ {a.sanction.divertTo}</span>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="w-12 shrink-0 tabular-nums text-slate-700">{nf.format(a.weight)}</span>
                          <div className="w-20"><Bar value={a.weight} max={estate[0]?.weight || 1} className={t.governed ? 'bg-emerald-400' : 'bg-red-400'} /></div>
                          <span className="text-[11px] tabular-nums text-slate-400">{totalWeight ? Math.round((a.weight / totalWeight) * 100) : 0}%</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-slate-600">{nf.format(a.users)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {a.enforced > 0 && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-200" title={`Policy acted on ${a.enforced} of ${a.winEvents} window events (${Math.round(a.enforcedShare * 100)}%)`}>{Math.round(a.enforcedShare * 100)}% enforced</span>}
                          {a.onEndpoint && <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200">Endpoint</span>}
                          {a.hasGrant && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200">OAuth</span>}
                          {a.lastSeen && <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-400 ring-1 ring-slate-200">{ago(a.lastSeen)}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap justify-end gap-1">
                          {a.sanction ? (
                            <button onClick={() => setSanction(a.name, null)}
                              className={`${btn} bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100`}
                              title="Remove this app's register entry">Undo</button>
                          ) : (
                            <>
                              <button onClick={() => setSanction(a.name, 'sanctioned')}
                                className={`${btn} bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100`}
                                title="Mark as the approved, sanctioned app (recorded locally)">Sanction</button>
                              <button onClick={() => setSanction(a.name, 'blocked')}
                                className={`${btn} bg-red-50 text-red-700 ring-red-200 hover:bg-red-100`}
                                title="Block it for everyone (recorded locally — the browser policy block list has no captured endpoint)">Block</button>
                              <button onClick={() => setDivertFor(a)}
                                className={`${btn} bg-sky-50 text-sky-700 ring-sky-200 hover:bg-sky-100`}
                                title="Divert its users to a sanctioned alternative (recorded locally)">Divert…</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <GapNote>
          No feed carries a sanction state, so the register is local and labelled. Enforcement is inferred from the loaded event window (the ≥50% rule is printed in the tier legend); Block and Divert mirror the browser policy's block list and redirectMappings, which have no captured endpoint yet. Ungoverned apps here are auto-queued in <Link to="/insights/remediation" className="font-semibold underline underline-offset-2">Remediation</Link> — registering them clears the item.
        </GapNote>
      </Panel>

      <div className="mb-1 grid gap-4 lg:grid-cols-2">
        <Panel title={`Register${registered.length ? ` · ${registered.length}` : ''}`}
          sub="What you've sanctioned, blocked, and diverted this session."
          right={sanctionCount(sanctions) > 0 && (
            <button onClick={clearSanctions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              title="Empty the local sanction register">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /></svg>
              Clear register
            </button>
          )}>
          {registered.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Nothing registered yet. Sanction the approved app first — it becomes the divert target for the rest.
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {registered.map((a) => {
                const t = tierMeta(a.tier)
                return (
                  <div key={a.name} className="flex items-center gap-3 py-2">
                    <AppIcon name={a.name} domain={a.domain} className="h-7 w-7" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">{a.name}{a.sanction.divertTo ? ` → ${a.sanction.divertTo}` : ''}</span>
                      <span className="block text-[11px] text-slate-400">{new Date(a.sanction.at).toLocaleString()}</span>
                    </span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${t.chip}`}>{t.label}</span>
                  </div>
                )
              })}
            </div>
          )}
          <GapNote>
            Local annotations only — wiring would need the browser policy endpoints (block list, redirect mappings) that no capture has produced yet.
          </GapNote>
        </Panel>

        <Panel title="Why the number can move" sub="The governed path already exists — the job is routing people onto it.">
          <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              {gatewayTotal != null ? `${nf.format(gatewayTotal)} requests already flow through the Airia gateway across ${nf.format(gatewayModels)} models — governed, logged, budgeted.` : 'Gateway traffic is the governed path — logged, budgeted, access-controlled.'}</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              Sanctioning the approved app moves its whole traffic share into the governed band — and makes it a divert target for everything else.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
              Diverting keeps the users but changes the destination; blocking removes the destination entirely. Both count as governed here because policy decides the outcome.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
              {unmanaged.length ? `${nf.format(unmanaged.length)} apps (${totalWeight ? Math.round((unmanaged.reduce((n, a) => n + a.weight, 0) / totalWeight) * 100) : 0}% of traffic) currently answer to nothing.` : 'Every observed app currently answers to a policy or the register.'}</li>
          </ul>
          <GapNote>
            No sanction history exists anywhere, so this is a snapshot, not a trend — the governed share can't be charted over time until a real register lands in the product.
          </GapNote>
        </Panel>
      </div>

      {divertFor && <DivertSheet app={divertFor} targets={divertTargets} eventDomains={eventDomains} onClose={() => setDivertFor(null)} />}
    </BetaShell>
  )
}
