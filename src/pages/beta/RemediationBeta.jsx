import { useState } from 'react'
import { Link } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import Kpi from '../../components/Kpi'
import AppIcon, { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel, GapNote } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince } from '../../lib/useDashboardFeeds'
import { sevChip, sevRank } from '../../lib/findings'
import { useAppActions, setAction, actionFor } from '../../lib/appActions'
import { useSanctions } from '../../lib/sanctions'
import {
  deriveRemediationItems, useRemediation, setRemediation, clearRemediation,
  remediationFor, remediationCount, STATUSES, statusMeta, TYPE_LABELS,
} from '../../lib/remediation'

const nf = new Intl.NumberFormat()
const FEEDS = ['dlp-violations', 'security-violations', 'responsible-ai-violations', 'browser-events',
  'users', 'cloud-ai-platform', 'cost-agents', 'mcp-tools', 'budget-evaluations', 'shadow-ai-top-apps', 'endpoint-apps']

const PERSONA_CHIP = {
  Security: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  Privacy: 'bg-rose-50 text-rose-700 ring-rose-200',
  Platform: 'bg-violet-50 text-violet-700 ring-violet-200',
  FinOps: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
}

const ageOf = (iso) => {
  const d = daysSince(iso)
  if (d == null) return null
  return d === 0 ? 'today' : `${d}d`
}

// Severity buckets by the same sevRank the chips use, so the split and the
// table can't disagree on what counts as critical.
const SEV_BUCKETS = [
  { label: 'Critical', rank: 4, cls: 'bg-red-500' },
  { label: 'High', rank: 3, cls: 'bg-orange-500' },
  { label: 'Medium', rank: 2, cls: 'bg-amber-500' },
  { label: 'Low', rank: 1, cls: 'bg-sky-500' },
]

// Age of an open item, in days since its own timestamp. The last bucket is the
// one that matters — everything else stays a single recessive hue.
const AGE_BUCKETS = [
  { label: '0–2d', upto: 2 },
  { label: '3–7d', upto: 7 },
  { label: '1–2w', upto: 14 },
  { label: '2–4w', upto: 30 },
  { label: '>30d', upto: Infinity },
]
const AGE_PLOT = 72

// Item drill-in: the full record, the status controls, a local note, and the
// one action with a documented endpoint (revoke) where it applies.
function RemediationSheet({ item, record, actions, onClose }) {
  const [note, setNote] = useState(record.note || '')
  const grantKey = item.app || item.grantApp
  const revoked = item.type === 'oauth' && grantKey && item.user && actionFor(actions, grantKey, item.user).revoked

  const revoke = () => {
    setAction(grantKey, item.user, { revoked: true })
    setRemediation(item.key, { status: 'resolved', note: note || 'Token revoke recorded locally.' })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ring-1 ${sevChip(item.severity)}`}>{item.severity}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{item.kind}</span>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ring-1 ${PERSONA_CHIP[item.persona] || 'bg-slate-50 text-slate-600 ring-slate-200'}`}>{item.persona}</span>
        </div>
        <h2 className="mt-2 text-lg font-semibold text-slate-900">{item.title}</h2>
        {item.detail && <p className="mt-1 text-sm text-slate-600">{item.detail}</p>}

        <dl className="mt-4 divide-y divide-slate-100 text-sm">
          {item.user && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-slate-400">User</dt>
              <dd><Link to={`/insights/ai-discovery/user/${encodeURIComponent(item.user)}`} className="font-medium text-indigo-600 hover:underline">{item.user}</Link></dd>
            </div>
          )}
          {item.app && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-slate-400">Application</dt>
              <dd><Link to={`/insights/ai-discovery/${encodeURIComponent(item.app)}`} className="font-medium text-indigo-600 hover:underline">{item.app}</Link></dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="text-slate-400">Source</dt>
            <dd className="font-medium text-slate-700">{item.source}</dd>
          </div>
          {item.when && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-slate-400">Observed</dt>
              <dd className="font-medium text-slate-700">{new Date(item.when).toLocaleString()}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-slate-400">Suggested</dt>
            <dd className="text-right text-slate-700">{item.suggested}</dd>
          </div>
        </dl>

        <h3 className="mt-5 text-sm font-semibold text-slate-800">Status</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {STATUSES.map((s) => (
            <button key={s.id} onClick={() => setRemediation(item.key, { status: s.id, note })}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ring-1 transition-colors ${record.status === s.id ? s.cls : 'bg-white text-slate-500 ring-slate-200 hover:bg-slate-50'}`}>
              {s.label}
            </button>
          ))}
        </div>

        <h3 className="mt-4 text-sm font-semibold text-slate-800">Note</h3>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2}
          placeholder="What was done, or why it was dismissed…"
          className="mt-1.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button onClick={() => setRemediation(item.key, { note })}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Save note</button>
          {item.type === 'shadow' && (
            <Link to="/insights/shadow-governed" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              title="Sanction, block, or divert it on the Shadow vs Governed ladder — registering it clears this item">
              Block or divert on Shadow vs Governed →
            </Link>
          )}
          {item.type === 'oauth' && item.user && (
            revoked
              ? <span className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 ring-1 ring-red-200">Token revoke recorded</span>
              : <button onClick={revoke} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                  title="Records the revoke locally and resolves this item — the documented route (POST /v1/spm/integrations/records/{id}/revoke) is not wired">
                  Revoke token & resolve
                </button>
          )}
          {record.at && <span className="ml-auto text-[11px] text-slate-400">updated {new Date(record.at).toLocaleString()}</span>}
        </div>

        <GapNote>
          Statuses and notes live in this browser only — no captured Airia feed exposes a case-management endpoint. The queue itself re-derives from the feeds on every load, so closing an item here never hides the underlying record.
        </GapNote>
      </div>
    </div>
  )
}

// The remediation half of the system: every actionable finding the feeds can
// derive, in one queue, with a tracked status. Discovery pages link in; this
// page closes the loop.
export default function RemediationBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const state = useRemediation()
  const actions = useAppActions()
  const sanctions = useSanctions()
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [openKey, setOpenKey] = useState(null)

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const appList = [...new Set([
    ...rowsOf(results['shadow-ai-top-apps']).map((a) => a.sourceApplication),
    ...events.map((e) => e.sourceApplication),
  ])].filter(Boolean).map((name) => ({ name, domain: appDomain(name, eventDomains) }))

  const items = deriveRemediationItems(results, { apps: appList, sanctions })
  const withStatus = items.map((it) => ({ ...it, record: remediationFor(state, it.key) }))

  const open = withStatus.filter((i) => i.record.status === 'open')
  const working = withStatus.filter((i) => ['acknowledged', 'in_progress'].includes(i.record.status))
  const resolved = withStatus.filter((i) => i.record.status === 'resolved')
  const dismissed = withStatus.filter((i) => i.record.status === 'dismissed')
  const critOpen = open.filter((i) => sevRank(i.severity) >= 3)

  const statusOrder = { open: 0, acknowledged: 1, in_progress: 1, resolved: 2, dismissed: 3 }
  const shown = withStatus
    .filter((i) => statusFilter === 'all' || i.record.status === statusFilter)
    .filter((i) => typeFilter === 'all' || i.type === typeFilter)
    .filter((i) => !search || JSON.stringify(i).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => statusOrder[a.record.status] - statusOrder[b.record.status] || sevRank(b.severity) - sevRank(a.severity))

  // The open queue's two shapes: how bad it is, and how long it's been waiting.
  const sevSplit = SEV_BUCKETS.map((b) => ({ ...b, value: open.filter((i) => sevRank(i.severity) === b.rank).length }))
  const sevTotal = sevSplit.reduce((n, b) => n + b.value, 0)

  const openAges = open.map((i) => daysSince(i.when)).filter((d) => d != null)
  const ageSplit = AGE_BUCKETS.map((b, idx) => {
    const from = idx === 0 ? -Infinity : AGE_BUCKETS[idx - 1].upto
    return { ...b, value: openAges.filter((d) => d > from && d <= b.upto).length }
  })
  const maxAge = Math.max(...ageSplit.map((b) => b.value), 1)
  const undated = open.length - openAges.length

  const typeCounts = Object.keys(TYPE_LABELS).map((t) => [t, withStatus.filter((i) => i.type === t).length])
  const openItem = withStatus.find((i) => i.key === openKey)

  const chipBtn = (active) => `rounded-md px-2.5 py-1 text-xs font-semibold ring-1 transition-colors ${active ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-500 ring-slate-200 hover:bg-slate-50'}`

  return (
    <BetaShell betaId="remediation" provenanceId="remediation" hook={hook}
      title="Remediation Center"
      subtitle="Every actionable finding the feeds can derive — violations, identity hygiene, token grants, failing agents, unrouted tools, budget breaches — in one queue with a tracked status.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Queue" value={nf.format(withStatus.length)} sub="derived from the loaded feeds" />
        <Kpi label="Open" value={nf.format(open.length)} tone={open.length ? 'bad' : 'ok'} sub={`${nf.format(critOpen.length)} critical or high`} />
        <Kpi label="Being worked" value={nf.format(working.length)} tone={working.length ? 'warn' : undefined} sub="acknowledged or in progress" />
        <Kpi label="Resolved" value={nf.format(resolved.length)} tone={resolved.length ? 'ok' : undefined} sub="locally recorded" />
        <Kpi label="Dismissed" value={nf.format(dismissed.length)} sub="accepted as-is" />
      </div>

      {open.length > 0 && (
        <div className="mb-4 grid gap-3 lg:grid-cols-2">
          <Panel title="Open by severity" sub={`${nf.format(open.length)} open · ${nf.format(critOpen.length)} critical or high`}>
            <div className="mt-3 flex h-6 w-full gap-0.5">
              {sevSplit.map((b) => b.value > 0 && (
                <div key={b.label} className={`${b.cls} first:rounded-l-md last:rounded-r-md`}
                  style={{ flexGrow: b.value, flexBasis: 0 }}
                  title={`${b.label}: ${nf.format(b.value)} of ${nf.format(sevTotal)} (${Math.round((b.value / sevTotal) * 100)}%)`} />
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
              {sevSplit.map((b) => (
                <span key={b.label} className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className={`h-2 w-2 rounded-sm ${b.value ? b.cls : 'bg-slate-200'}`} />
                  {b.label}
                  <span className="font-semibold tabular-nums text-slate-700">{nf.format(b.value)}</span>
                </span>
              ))}
            </div>
          </Panel>

          <Panel title="Age of open items"
            sub={undated ? `${nf.format(undated)} of ${nf.format(open.length)} carry no timestamp and are not plotted` : 'days since each finding’s own timestamp'}>
            {openAges.length === 0 ? (
              <div className="py-7 text-center text-sm text-slate-400">No open item carries a date.</div>
            ) : (
              <>
                <div className="mt-3 flex items-end gap-2" style={{ height: AGE_PLOT + 20 }}>
                  {ageSplit.map((b, i) => (
                    <div key={b.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className="text-[11px] font-semibold tabular-nums text-slate-600">{b.value || ''}</span>
                      <div className={`w-full rounded-t ${i === ageSplit.length - 1 && b.value ? 'bg-red-500' : 'bg-indigo-300'}`}
                        style={{ height: b.value ? Math.max((b.value / maxAge) * AGE_PLOT, 3) : 0 }}
                        title={`${b.label}: ${nf.format(b.value)} open`} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-2 border-t border-slate-100 pt-1.5">
                  {ageSplit.map((b) => (
                    <span key={b.label} className="min-w-0 flex-1 text-center text-[10px] text-slate-400">{b.label}</span>
                  ))}
                </div>
              </>
            )}
          </Panel>
        </div>
      )}

      <Panel title="Queue table" className="mb-1"
        sub="Click an item for the full record, status controls, and the actions that apply."
        right={remediationCount(state) > 0 && (
          <button onClick={clearRemediation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            title="Forget every locally-recorded status and note — items return to Open">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /></svg>
            Clear {nf.format(remediationCount(state))} local record{remediationCount(state) === 1 ? '' : 's'}
          </button>
        )}>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button onClick={() => setStatusFilter('all')} className={chipBtn(statusFilter === 'all')}>All · {withStatus.length}</button>
          {STATUSES.map((s) => {
            const n = withStatus.filter((i) => i.record.status === s.id).length
            return <button key={s.id} onClick={() => setStatusFilter(s.id)} className={chipBtn(statusFilter === s.id)}>{s.label} · {n}</button>
          })}
          <span className="mx-1 h-4 w-px bg-slate-200" />
          <button onClick={() => setTypeFilter('all')} className={chipBtn(typeFilter === 'all')}>All types</button>
          {typeCounts.map(([t, n]) => n > 0 && (
            <button key={t} onClick={() => setTypeFilter(t)} className={chipBtn(typeFilter === t)}>{TYPE_LABELS[t]} · {n}</button>
          ))}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search queue…"
            className="ml-auto rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none" />
        </div>

        {shown.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            {withStatus.length === 0 ? 'Nothing derivable from the loaded feeds.' : 'No item matches the filters.'}
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Severity</th>
                  <th className="px-3 py-2 font-semibold">Finding</th>
                  <th className="px-3 py-2 font-semibold">Persona</th>
                  <th className="px-3 py-2 font-semibold">User</th>
                  <th className="px-3 py-2 font-semibold">App</th>
                  <th className="px-3 py-2 font-semibold">Age</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 30).map((i) => {
                  const meta = statusMeta(i.record.status)
                  const settled = ['resolved', 'dismissed'].includes(i.record.status)
                  return (
                    <tr key={i.key} onClick={() => setOpenKey(i.key)}
                      className={`cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50 ${settled ? 'opacity-55' : ''}`}>
                      <td className="py-2 pr-3">
                        <span className={`inline-flex w-16 justify-center rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${sevChip(i.severity)}`}>{i.severity}</span>
                      </td>
                      <td className="max-w-96 px-3 py-2">
                        <div className="truncate font-medium text-slate-800" title={i.title}>{i.title}</div>
                        <div className="truncate text-[11px] text-slate-400">{i.kind} · {i.source}</div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${PERSONA_CHIP[i.persona] || 'bg-slate-50 text-slate-600 ring-slate-200'}`}>{i.persona}</span>
                      </td>
                      <td className="px-3 py-2">
                        {i.user ? (
                          <Link to={`/insights/ai-discovery/user/${encodeURIComponent(i.user)}`} onClick={(e) => e.stopPropagation()}
                            className="text-xs text-indigo-600 hover:underline">{i.user.split('@')[0]}</Link>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2">
                        {i.app ? (
                          <Link to={`/insights/ai-discovery/${encodeURIComponent(i.app)}`} onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-indigo-600">
                            <AppIcon name={i.app} domain={appDomain(i.app, eventDomains)} className="h-5 w-5" />
                            {i.app}
                          </Link>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500">{ageOf(i.when) || '—'}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${meta.cls}`}>{meta.label}</span>
                        {i.record.note && <span className="ml-1 text-slate-300" title={i.record.note}>✎</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {shown.length > 30 && <div className="pt-2 text-xs text-slate-400">+ {shown.length - 30} more match the filters.</div>}
          </div>
        )}

        <GapNote>
          The queue re-derives from the feeds on every load — nothing is manually added, so it cannot drift from the data. Statuses and notes are local annotations: Airia exposes no case-management endpoint in any captured feed. Of the suggested actions, only the OAuth revoke has a documented route (not wired); the rest are process, and saying so beats a button that wouldn't act.
        </GapNote>
      </Panel>

      {openItem && (
        <RemediationSheet item={openItem} record={openItem.record} actions={actions} onClose={() => setOpenKey(null)} />
      )}
    </BetaShell>
  )
}
