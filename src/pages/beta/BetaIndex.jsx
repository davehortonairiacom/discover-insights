import { useState } from 'react'
import { Link } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel } from '../../components/DashShell'
import { Ring, RingLegend, HBars, StackedBars } from '../../components/charts'
import { ProvenanceTip } from '../../components/Provenance'
import { BETA, PERSONAS, betaByPersona, betaReadiness } from '../../lib/insightsBeta'
import { feedById } from '../../lib/feeds'
import { useDashboardFeeds, rowsOf } from '../../lib/useDashboardFeeds'
import { useSanctions } from '../../lib/sanctions'
import { useRemediation } from '../../lib/remediation'
import { ROLLUP_FEEDS, rollupMetric } from '../../lib/betaRollup'
import { ROLLUP_MIRRORS, provenanceFor } from '../../lib/provenance'
import { verifyDashboard } from '../../lib/verify'

const nf = new Intl.NumberFormat()
const TONE = { bad: 'text-red-600', warn: 'text-amber-600', ok: 'text-emerald-600' }

// The three honest states a rebuilt widget can be in. Colours are shared by the
// ring, the per-dashboard bars and the status chips, so one hue means one thing
// everywhere on the page.
const STATUS = [
  { key: 'live', label: 'Buildable', color: '#10b981', chip: 'bg-emerald-50 text-emerald-700' },
  { key: 'partial', label: 'Partial', color: '#f59e0b', chip: 'bg-amber-50 text-amber-700' },
  { key: 'gap', label: 'Gap', color: '#ef4444', chip: 'bg-red-50 text-red-700' },
]
const statusMeta = (k) => STATUS.find((s) => s.key === k) || STATUS[0]

// A tile's mini chart. A part-to-whole split becomes a small ring beside the
// number; a ranking becomes animated bars beneath it. Same two shapes as
// before, same vocabulary as the AI App Discovery cards.
function RollupChart({ chart }) {
  if (!chart || chart.kind !== 'bars') return null
  return (
    <div className="mt-3">
      {chart.caption && <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-400">{chart.caption}</div>}
      <HBars items={chart.items.map((i) => ({ ...i, key: i.label }))} labelWidth="w-20" />
    </div>
  )
}

// One widget per dashboard: its headline number, computed from the same feeds
// and by the same rule the dashboard itself uses.
function RollupWidget({ entry, metric }) {
  const liveFeeds = entry.feeds.filter((id) => feedById(id)?.verified === 'live').length
  const gaps = entry.widgets.filter((w) => w.status === 'gap').length
  const ready = betaReadiness(entry) === 'ready'
  const split = metric.chart?.kind === 'split' ? metric.chart.parts : null
  const splitTotal = split ? split.reduce((n, p) => n + (p.value || 0), 0) : 0

  return (
    <Link to={`/beta/${entry.id}`}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-indigo-300">
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 text-sm font-semibold text-slate-800 group-hover:text-indigo-700">{entry.name}</span>
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${ready ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {ready ? 'All feeds live' : 'Some unconfirmed'}
        </span>
      </div>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* The tile re-derives the dashboard's own headline, so its tip is that
              dashboard's component — exact endpoint and fields, one description. */}
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600" title={metric.hint || undefined}>
            {metric.label}
            {ROLLUP_MIRRORS[entry.id] && (
              <ProvenanceTip dashboardId={entry.id} componentKey={ROLLUP_MIRRORS[entry.id]} align="left" />
            )}
          </div>
          <div className={`text-3xl font-semibold tabular-nums ${TONE[metric.tone] || 'text-slate-900'}`}>
            {metric.value ?? '—'}
          </div>
        </div>
        {split && splitTotal > 0 && (
          <Ring size={64} thickness={11}
            slices={split.map((p) => ({ key: p.label, label: p.label, value: p.value, color: p.color }))} />
        )}
      </div>

      <div className="mt-0.5 flex-1 text-[11px] text-slate-400">{metric.sub}</div>

      {split && splitTotal > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5">
          {split.map((p) => (
            <span key={p.label} className="flex items-center gap-1 text-[10px] text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
              {p.label}
              <span className="tabular-nums text-slate-400">{p.display ?? nf.format(p.value)}</span>
            </span>
          ))}
        </div>
      )}

      <RollupChart chart={metric.chart} />

      <div className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
        {entry.feeds.length} feeds · {liveFeeds} verified live · {gaps} stated gaps
      </div>
    </Link>
  )
}

// The beta section's headline: how much of the competitor's surface this rebuild
// actually covers, then a roll-up of every dashboard below it grouped by the
// persona it serves, then the widget-by-widget mapping — filtered by whatever
// you click above.
export default function BetaIndex() {
  const hook = useDashboardFeeds(ROLLUP_FEEDS, { allowDemo: true })
  const { results } = hook
  const sanctions = useSanctions()
  const remediation = useRemediation()
  // Two cross-filters over the detail tables: a widget status, and a dashboard.
  const [status, setStatus] = useState(null)
  const [board, setBoard] = useState(null)

  const events = rowsOf(results['browser-events'])
  const eventDomains = domainsFromEvents(events)
  const apps = [...new Set([
    ...rowsOf(results['shadow-ai-top-apps']).map((a) => a.sourceApplication),
    ...events.map((e) => e.sourceApplication),
  ])].filter(Boolean).map((name) => ({ name, domain: appDomain(name, eventDomains) }))
  const ctx = { sanctions, remediation, apps }

  // ---- The rebuild's own coverage. Nothing here reads a feed: it is what the
  // catalog declares about itself, which is the one number this page is for.
  const allWidgets = BETA.flatMap((b) => b.widgets)
  const statusSlices = STATUS.map((s) => ({
    key: s.key, label: s.label, color: s.color,
    value: allWidgets.filter((w) => w.status === s.key).length,
  }))
  const buildable = statusSlices[0].value

  const boards = BETA.map((b) => ({
    key: b.id,
    label: b.name,
    values: Object.fromEntries(STATUS.map((s) => [s.key, b.widgets.filter((w) => w.status === s.key).length])),
  }))

  // ---- The measured counterpart. Where the band above is the catalog's claim
  // about itself, this is what the run observed: for every field a component
  // says it reads, was that field actually on the rows that came back?
  const VERIFY_SEGMENTS = [
    { key: 'verified', label: 'Fields verified', color: '#10b981' },
    { key: 'partial', label: 'Partly present', color: '#f59e0b' },
    { key: 'fields-missing', label: 'Field absent', color: '#ef4444' },
    { key: 'unavailable', label: 'No response', color: '#cbd5e1' },
  ]
  const verifiedBoards = BETA.map((b) => {
    const v = verifyDashboard(provenanceFor(b.id), results)
    return {
      key: b.id,
      label: b.name,
      pct: v?.pct ?? null,
      values: Object.fromEntries(VERIFY_SEGMENTS.map((seg) => [seg.key, v?.tally?.[seg.key] || 0])),
    }
  })
  const verifyTotals = VERIFY_SEGMENTS.map((seg) => ({
    key: seg.key, label: seg.label, color: seg.color,
    value: verifiedBoards.reduce((n, b) => n + b.values[seg.key], 0),
  }))
  const verifyChecked = verifyTotals.reduce((n, t) => n + t.value, 0)
  const verifyOk = verifyTotals[0].value

  const readyBoards = BETA.filter((b) => betaReadiness(b) === 'ready').length
  const allFeeds = [...new Set(BETA.flatMap((b) => b.feeds))]
  const liveFeeds = allFeeds.filter((id) => feedById(id)?.verified === 'live').length
  const gapsByBoard = BETA
    .map((b) => ({ key: b.id, label: b.name, value: b.widgets.filter((w) => w.status === 'gap').length, color: '#ef4444' }))
    .filter((b) => b.value > 0)

  const filtered = BETA
    .filter((b) => !board || b.id === board)
    .map((b) => ({ ...b, shown: b.widgets.filter((w) => !status || w.status === status) }))
    .filter((b) => b.shown.length > 0)
  const shownCount = filtered.reduce((n, b) => n + b.shown.length, 0)
  const filterChip = [status && statusMeta(status).label, board && BETA.find((b) => b.id === board)?.name]
    .filter(Boolean).join(' · ')

  return (
    <BetaShell hook={hook} backTo={null} provenanceId="beta-index"
      title="Insights Beta"
      subtitle="Dashboards derived from Reco's AI-governance screens, rebuilt on the Airia feeds in the catalog. The band below is how much of their surface this rebuild covers; every chart on it filters the mapping at the foot of the page.">

      {/* ---------------- What the rebuild covers ---------------- */}
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel title="Their widgets, rebuilt" sub="Click a slice to filter the mapping below.">
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Ring slices={statusSlices} size={116} thickness={17}
              centerValue={`${Math.round((buildable / allWidgets.length) * 100)}%`} centerLabel="buildable"
              onSlice={setStatus} activeKey={status} />
            <RingLegend slices={statusSlices} total={allWidgets.length} onSlice={setStatus} activeKey={status} />
          </div>
          <p className="mt-2 text-[10px] text-slate-400">
            {nf.format(buildable)} of {nf.format(allWidgets.length)} widgets across {BETA.length} dashboards.
          </p>
        </Panel>

        <Panel title="Dashboards">
          <div className="mt-2 flex items-center justify-between gap-3">
            <div>
              <div className="text-3xl font-semibold tabular-nums text-slate-900">{BETA.length}</div>
              <div className="text-[11px] text-slate-400">{readyBoards} on all-live feeds</div>
            </div>
            <Ring size={64} thickness={11} slices={[
              { key: 'ready', label: 'All feeds live', value: readyBoards, color: '#10b981' },
              { key: 'unconfirmed', label: 'Some unconfirmed', value: BETA.length - readyBoards, color: '#f59e0b' },
            ]} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />All feeds live {readyBoards}</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Some unconfirmed {BETA.length - readyBoards}</span>
          </div>
        </Panel>

        <Panel title="Feeds behind them">
          <div className="mt-2 flex items-center justify-between gap-3">
            <div>
              <div className="text-3xl font-semibold tabular-nums text-slate-900">{allFeeds.length}</div>
              <div className="text-[11px] text-slate-400">{liveFeeds} verified live</div>
            </div>
            <Ring size={64} thickness={11} slices={[
              { key: 'live', label: 'Verified live', value: liveFeeds, color: '#6366f1' },
              { key: 'doc', label: 'Documented only', value: allFeeds.length - liveFeeds, color: '#cbd5e1' },
            ]} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />Verified live {liveFeeds}</span>
            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-slate-300" />Documented {allFeeds.length - liveFeeds}</span>
          </div>
        </Panel>

        <Panel title="Declared gaps" sub="Widgets no Airia feed can supply.">
          <div className="mt-2">
            <HBars items={gapsByBoard} labelWidth="w-32" onBar={setBoard} activeKey={board} />
          </div>
        </Panel>
      </div>

      {/* ---------------- Declared coverage, then measured ---------------- */}
      <div className="mb-4 grid gap-3 2xl:grid-cols-2">
      <Panel title="Rebuild coverage by dashboard"
        sub="Bar length is how many widgets each screen carries; click a row to filter the mapping below."
        right={(
          <div className="flex flex-wrap items-center gap-3">
            {STATUS.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.label}
              </span>
            ))}
          </div>
        )}>
        <div className="mt-3">
          <StackedBars items={boards} segments={STATUS} onRow={setBoard} activeKey={board} labelWidth="w-48" />
        </div>
      </Panel>

      <Panel title="Field checks against this run"
        sub={verifyChecked
          ? `${verifyOk} of ${verifyChecked} components had every declared field present on the rows that came back.`
          : 'Nothing loaded yet — run the feeds to check the model against real responses.'}
        right={(
          <div className="flex flex-wrap items-center gap-3">
            {verifyTotals.map((t) => (
              <span key={t.key} className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className="h-2 w-2 rounded-sm" style={{ background: t.color }} />{t.label}
              </span>
            ))}
          </div>
        )}>
        {!verifyChecked ? (
          <div className="py-10 text-center text-sm text-slate-400">No responses to verify against.</div>
        ) : (
          <>
            <div className="mt-3">
              <StackedBars items={verifiedBoards} segments={VERIFY_SEGMENTS} onRow={setBoard} activeKey={board} labelWidth="w-48" />
            </div>
            <p className="mt-2 text-[10px] text-amber-700">
              This measures the provenance model, not the rebuild: it asks whether each field a panel says it reads
              actually arrived. It cannot judge a declared gap — “no feed carries a sanction state” is a conclusion
              about the whole catalog, not a failed field lookup, so no API can confirm it.
            </p>
          </>
        )}
      </Panel>
      </div>

      {/* ---------------- Persona roll-up ---------------- */}
      {PERSONAS.map((p) => {
        const items = betaByPersona(p.id)
        return (
          <section key={p.id} className="mb-6">
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <h2 className="text-sm font-semibold text-slate-800">{p.name}</h2>
              {/* The tiles are links rather than Panels, so they cannot resolve a
                  tip from a title — they all share one provenance entry. */}
              <ProvenanceTip dashboardId="beta-index" componentKey="persona-rollup" align="left" />
              <span className="text-xs text-slate-400">{p.blurb}</span>
            </div>
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                No beta dashboard yet. Nearest signals: {p.nearestSignals}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((b) => {
                  const metric = rollupMetric(b.id, results, ctx)
                  return metric ? <RollupWidget key={b.id} entry={b} metric={metric} /> : null
                })}
              </div>
            )}
          </section>
        )
      })}

      {/* ---------------- The mapping, filtered ---------------- */}
      <div className="mb-2 mt-6 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold text-slate-800">What each dashboard rebuilds, widget by widget</h2>
        <span className="text-xs text-slate-400">
          {shownCount === allWidgets.length
            ? `${nf.format(allWidgets.length)} widgets`
            : `${nf.format(shownCount)} of ${nf.format(allWidgets.length)} widgets`}
        </span>
        {(status || board) && (
          <button onClick={() => { setStatus(null); setBoard(null) }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100">
            {filterChip}
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          No widget matches that filter.
        </div>
      ) : filtered.map((b) => (
        <section key={b.id} className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">{b.name}</h2>
              <p className="mt-0.5 text-xs text-slate-400">{b.source}</p>
            </div>
            <Link to={`/beta/${b.id}`} className="text-xs font-semibold text-indigo-600 hover:underline">Open dashboard →</Link>
          </div>
          <p className="mt-2 text-xs text-slate-500">{b.headline}</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 pr-4 font-semibold">Their widget</th>
                  <th className="pb-2 pr-4 font-semibold">Airia source</th>
                  <th className="pb-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {b.shown.map((w) => (
                  <tr key={w.reco} className="border-b border-slate-100 align-top last:border-0">
                    <td className="py-2 pr-4 text-slate-700">{w.reco}</td>
                    <td className="py-2 pr-4 text-xs text-slate-500">{w.airia}</td>
                    <td className="py-2">
                      <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ${statusMeta(w.status).chip}`}>
                        {statusMeta(w.status).label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.shown.length < b.widgets.length && (
            <p className="mt-2 text-[11px] text-slate-400">
              {b.widgets.length - b.shown.length} more widget{b.widgets.length - b.shown.length === 1 ? '' : 's'} on this dashboard are hidden by the filter.
            </p>
          )}
        </section>
      ))}
    </BetaShell>
  )
}
