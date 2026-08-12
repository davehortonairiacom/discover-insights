import { useState } from 'react'
import { Link } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import Kpi from '../../components/Kpi'
import Donut from '../../components/Donut'
import AppIcon, { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf } from '../../lib/useDashboardFeeds'
import { rowMentions, whenOf, severityOf, summaryOf, sevChip, sevRank, userOf, dataTypesOf, outcomeOf } from '../../lib/findings'

const nf = new Intl.NumberFormat()
const FEEDS = ['dlp-violations', 'security-violations', 'responsible-ai-violations', 'browser-events', 'users', 'shadow-ai-top-apps']

const KINDS = [
  ['dlp-violations', 'DLP', '#ef4444'],
  ['security-violations', 'Security', '#f59e0b'],
  ['responsible-ai-violations', 'Responsible AI', '#6366f1'],
]

// Violation drill-in: everything the row carries, read defensively, with the
// links a privacy analyst would reach for next — the user, the app, the raw
// feed, and the remediation queue where the item is tracked.
function ViolationSheet({ v, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>

        <div className="flex items-center gap-2">
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ring-1 ${sevChip(v.severity)}`}>{v.severity}</span>
          <span className="text-xs text-slate-400">{v.kind} · {v.when ? new Date(v.when).toLocaleString() : 'no timestamp'}</span>
        </div>
        <h2 className="mt-2 text-lg font-semibold text-slate-900">{v.title}</h2>
        {v.detail && <p className="mt-1 text-sm text-slate-600">{v.detail}</p>}

        <dl className="mt-4 divide-y divide-slate-100 text-sm">
          {v.outcome && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-slate-400">Outcome</dt>
              <dd className={`font-medium ${/block/i.test(v.outcome) ? 'text-red-600' : /redact/i.test(v.outcome) ? 'text-amber-600' : 'text-slate-700'}`}>{v.outcome}</dd>
            </div>
          )}
          {v.dataTypes.length > 0 && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="shrink-0 text-slate-400">Data types</dt>
              <dd className="flex flex-wrap justify-end gap-1">
                {v.dataTypes.map((t) => <span key={t} className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200">{t}</span>)}
              </dd>
            </div>
          )}
          {v.user && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-slate-400">User</dt>
              <dd><Link to={`/insights/ai-discovery/user/${encodeURIComponent(v.user)}`} className="font-medium text-indigo-600 hover:underline">{v.user}</Link></dd>
            </div>
          )}
          {v.app && (
            <div className="flex justify-between gap-4 py-1.5">
              <dt className="text-slate-400">Application</dt>
              <dd><Link to={`/insights/ai-discovery/${encodeURIComponent(v.app)}`} className="font-medium text-indigo-600 hover:underline">{v.app}</Link></dd>
            </div>
          )}
        </dl>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/insights/remediation" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500">Track in Remediation →</Link>
          <Link to={`/feeds/${v.feedId}`} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Source feed</Link>
        </div>

        <GapNote>
          Fields here are read defensively — the violation feeds are documented but their live field names are unconfirmed, so anything the row doesn't carry is simply absent rather than guessed.
        </GapNote>
      </div>
    </div>
  )
}

// The privacy persona's view: what left the boundary, what kind of data it
// was, who did it, and where it went — attributable activity with evidence
// links, per the SAIG framing.
export default function PrivacyExposureBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook
  const [sheet, setSheet] = useState(null)

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const directory = new Map(rowsOf(results['users']).map((u) => [u.email, u]))

  // The observed app estate, for matching violations to apps.
  const appList = [...new Set([
    ...rowsOf(results['shadow-ai-top-apps']).map((a) => a.sourceApplication),
    ...events.map((e) => e.sourceApplication),
  ])].filter(Boolean).map((name) => ({ name, domain: appDomain(name, eventDomains) }))

  // Normalise all three feeds into one violation list.
  const violations = KINDS.flatMap(([feedId, kind]) =>
    rowsOf(results[feedId]).map((r) => ({
      feedId, kind,
      severity: severityOf(r) || (kind === 'Responsible AI' ? 'Medium' : 'High'),
      title: summaryOf(r),
      detail: typeof r.description === 'string' ? r.description : null,
      user: userOf(r),
      app: appList.find((a) => rowMentions(r, a.name, a.domain))?.name || null,
      when: whenOf(r),
      dataTypes: dataTypesOf(r),
      outcome: outcomeOf(r),
    }))
  ).sort((a, b) => new Date(b.when || 0) - new Date(a.when || 0))

  const dlpCount = rowsOf(results['dlp-violations']).length
  const dlpTotal = popOf(results['dlp-violations'])
  const critical = violations.filter((v) => sevRank(v.severity) >= 3)
  const usersImplicated = new Set(violations.map((v) => v.user).filter(Boolean))
  const appsImplicated = new Set(violations.map((v) => v.app).filter(Boolean))
  const stopped = violations.filter((v) => /block|redact/i.test(String(v.outcome || '')))
  const withOutcome = violations.filter((v) => v.outcome)

  // Daily counts for the last 14 days, per kind — stacked bars.
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400000)
    return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), byKind: { DLP: 0, Security: 0, 'Responsible AI': 0 } }
  })
  const dayIndex = new Map(days.map((d, i) => [d.key, i]))
  for (const v of violations) {
    const t = new Date(v.when)
    if (Number.isNaN(+t)) continue
    const i = dayIndex.get(t.toISOString().slice(0, 10))
    if (i != null) days[i].byKind[v.kind] += 1
  }
  const maxDay = Math.max(...days.map((d) => d.byKind.DLP + d.byKind.Security + d.byKind['Responsible AI']), 1)

  // Severity + data-type + outcome breakdowns.
  const bySeverity = ['Critical', 'High', 'Medium', 'Low'].map((label) => ({
    key: label, label,
    value: violations.filter((v) => String(v.severity).toLowerCase() === label.toLowerCase()).length,
    color: { Critical: '#dc2626', High: '#ef4444', Medium: '#f59e0b', Low: '#38bdf8' }[label],
  })).filter((s) => s.value > 0)
  const typeCounts = new Map()
  for (const v of violations) for (const t of v.dataTypes) typeCounts.set(t, (typeCounts.get(t) || 0) + 1)
  const untyped = violations.filter((v) => v.kind === 'DLP' && v.dataTypes.length === 0).length
  const dataTypes = [...typeCounts].sort((a, b) => b[1] - a[1])
  const maxType = dataTypes[0]?.[1] || 1
  const outcomes = ['Blocked', 'Redacted', 'Alerted'].map((o) => ({ o, n: withOutcome.filter((v) => new RegExp(o, 'i').test(v.outcome)).length }))

  // Per-app and per-user exposure tables.
  const byApp = [...appsImplicated].map((app) => {
    const rows = violations.filter((v) => v.app === app)
    return { app, dlp: rows.filter((v) => v.kind === 'DLP').length, sec: rows.filter((v) => v.kind === 'Security').length, rai: rows.filter((v) => v.kind === 'Responsible AI').length, total: rows.length, last: rows[0]?.when }
  }).sort((a, b) => b.total - a.total)
  const byUser = [...usersImplicated].map((email) => {
    const rows = violations.filter((v) => v.user === email)
    const person = directory.get(email)
    const worst = rows.reduce((w, v) => sevRank(v.severity) > sevRank(w) ? v.severity : w, 'Low')
    return { email, name: person ? `${person.firstName} ${person.lastName}` : email, total: rows.length, worst, types: [...new Set(rows.flatMap((v) => v.dataTypes))], last: rows[0]?.when }
  }).sort((a, b) => b.total - a.total)

  return (
    <BetaShell betaId="privacy-exposure" provenanceId="privacy-exposure" hook={hook}
      title="Privacy · Data Exposure"
      subtitle="What left the boundary — the data types involved, the identities behind them, and whether policy stopped it at the source.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="DLP violations" value={nf.format(dlpCount)}
          sub={dlpTotal != null && dlpTotal > dlpCount ? `window · server reports ${nf.format(dlpTotal)} all-time` : 'loaded window'} />
        <Kpi label="Critical / High" value={nf.format(critical.length)} tone={critical.length ? 'bad' : 'ok'} sub="across all three violation feeds" />
        <Kpi label="Stopped at source" value={withOutcome.length ? `${Math.round((stopped.length / withOutcome.length) * 100)}%` : '—'}
          tone={withOutcome.length && stopped.length / withOutcome.length >= 0.5 ? 'ok' : 'warn'}
          sub={withOutcome.length ? `${nf.format(stopped.length)} blocked or redacted of ${nf.format(withOutcome.length)} with outcomes` : 'no outcome field on loaded rows'} />
        <Kpi label="Identities implicated" value={nf.format(usersImplicated.size)} tone={usersImplicated.size ? 'warn' : 'ok'} sub="named in at least one violation" />
        <Kpi label="Apps implicated" value={nf.format(appsImplicated.size)} sub="matched by name or domain" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Violations, last 14 days" sub="Daily counts across the three feeds — stacked by kind.">
          <div className="mt-4 flex h-36 items-end gap-1.5">
            {days.map((d) => {
              const total = d.byKind.DLP + d.byKind.Security + d.byKind['Responsible AI']
              return (
                <div key={d.key} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${d.key}: ${d.byKind.DLP} DLP · ${d.byKind.Security} security · ${d.byKind['Responsible AI']} RAI`}>
                  <div className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(total / maxDay) * 85}%`, minHeight: total ? 4 : 0 }}>
                    {KINDS.map(([, kind, color]) => d.byKind[kind] > 0 && (
                      <div key={kind} style={{ background: color, flexGrow: d.byKind[kind] }} />
                    ))}
                  </div>
                  <span className="text-[9px] text-slate-300">{d.label}</span>
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
            {KINDS.map(([, kind, color]) => (
              <span key={kind} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: color }} />{kind}</span>
            ))}
          </div>
          <GapNote>
            One loaded page per feed — days before the window's edge read as zero here, not as calm. A real trend needs the pagination walk Discovery doesn't do.
          </GapNote>
        </Panel>

        <Panel title="Severity & outcome" sub="How bad, and what the policy engine did about it.">
          <div className="mt-3 flex items-center gap-4">
            <Donut size={150} thickness={20} slices={bySeverity} centerValue={nf.format(violations.length)} centerLabel="violations" />
            <div className="min-w-0 flex-1 space-y-1.5">
              {bySeverity.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-600"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
                  <span className="tabular-nums text-slate-500">{s.value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 space-y-1.5">
            {outcomes.map(({ o, n }) => (
              <div key={o}>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-slate-600">{o}</span>
                  <span className="tabular-nums text-slate-500">{nf.format(n)}</span>
                </div>
                <Bar value={n} max={Math.max(...outcomes.map((x) => x.n), 1)} className={o === 'Blocked' ? 'bg-red-400' : o === 'Redacted' ? 'bg-amber-400' : 'bg-sky-400'} />
              </div>
            ))}
            {withOutcome.length === 0 && <div className="text-xs text-slate-400">No outcome field on the loaded rows.</div>}
          </div>
        </Panel>

        <Panel title="Data types detected" sub="What kind of data the DLP engine saw leaving.">
          {dataTypes.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No data-type field on the loaded rows.</div>
          ) : (
            <div className="mt-3 space-y-2">
              {dataTypes.slice(0, 8).map(([t, n]) => (
                <div key={t}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-600">{t}</span>
                    <span className="tabular-nums text-slate-500">{nf.format(n)}</span>
                  </div>
                  <Bar value={n} max={maxType} className="bg-rose-400" />
                </div>
              ))}
            </div>
          )}
          {untyped > 0 && <div className="mt-3 text-[11px] text-slate-400">{untyped} DLP row{untyped === 1 ? '' : 's'} carried no recognisable data-type field — unclassified, not zero.</div>}
        </Panel>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Exposure by application" sub="Where flagged activity points. Click through for the app's full report.">
          {byApp.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No violation matched an observed app.</div>
          ) : (
            <div className="mt-3 space-y-1">
              {byApp.slice(0, 8).map((r) => (
                <Link key={r.app} to={`/insights/ai-discovery/${encodeURIComponent(r.app)}`}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
                  <AppIcon name={r.app} domain={appDomain(r.app, eventDomains)} className="h-7 w-7" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{r.app}</span>
                    <span className="block text-[11px] text-slate-400">{r.dlp} DLP · {r.sec} security · {r.rai} RAI</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">{r.total}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Top implicated identities" sub="Who the violations name. Click through for the user's estate.">
          {byUser.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No violation names a user in the loaded windows.</div>
          ) : (
            <div className="mt-3 space-y-1">
              {byUser.slice(0, 8).map((r) => (
                <Link key={r.email} to={`/insights/ai-discovery/user/${encodeURIComponent(r.email)}`}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">
                    {r.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{r.name}</span>
                    <span className="block truncate text-[11px] text-slate-400">{r.types.length ? r.types.slice(0, 3).join(', ') : 'no data types recorded'}</span>
                  </span>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${sevChip(r.worst)}`}>{r.worst}</span>
                  <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-700">{r.total}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title={`Recent violations${violations.length ? ` · ${violations.length}` : ''}`}
        sub="Newest first across all three feeds. Click a row for the full record and its evidence links.">
        {violations.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">No violations in the loaded windows.</div>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {violations.slice(0, 12).map((v, i) => (
              <button key={i} onClick={() => setSheet(v)} className="flex w-full items-center gap-3 py-2 text-left transition-colors hover:bg-slate-50">
                <span className={`w-16 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-medium ring-1 ${sevChip(v.severity)}`}>{v.severity}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-700">{v.title}</span>
                  <span className="block truncate text-[11px] text-slate-400">
                    {v.kind}{v.user ? ` · ${v.user}` : ''}{v.when ? ` · ${new Date(v.when).toLocaleString()}` : ''}
                  </span>
                </span>
                {v.dataTypes.slice(0, 2).map((t) => (
                  <span key={t} className="hidden shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200 sm:inline-flex">{t}</span>
                ))}
                {v.app && <AppIcon name={v.app} domain={appDomain(v.app, eventDomains)} className="h-6 w-6 shrink-0" />}
              </button>
            ))}
            {violations.length > 12 && <div className="pt-2 text-xs text-slate-400">+ {violations.length - 12} more in the loaded windows.</div>}
          </div>
        )}
      </Panel>

      {sheet && <ViolationSheet v={sheet} onClose={() => setSheet(null)} />}
    </BetaShell>
  )
}
