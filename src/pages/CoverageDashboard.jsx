import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Donut from '../components/Donut'
import { feedById, isLoadable } from '../lib/feeds'
import { insightById } from '../lib/insights'
import { loadAllFeeds } from '../lib/airia'
import { useConnection, isConnected } from '../lib/connection'
import {
  COVERAGE_FEEDS, GOVERNANCE_UNITS, coverageSurfaces, surfacePct, overallCoverage,
  governanceSplit, splitTotals, knownGaps, readDenominators, writeDenominators,
} from '../lib/dashboards'

const nf = new Intl.NumberFormat()
const INSIGHT_ID = 'coverage-confidence'

const STATE = {
  active: { label: 'Active', dot: 'bg-emerald-400', chip: 'bg-emerald-50 text-emerald-700' },
  pilot: { label: 'Pilot', dot: 'bg-amber-400', chip: 'bg-amber-50 text-amber-700' },
  gap: { label: 'Gap', dot: 'bg-slate-300', chip: 'bg-slate-100 text-slate-500' },
}

const SLICE_COLOR = {
  inventory: '#10b981', external: '#f59e0b', shadow: '#7c3aed',
  gateway: '#4f46e5', mcp: '#0ea5e9', browser: '#7c3aed',
}

function Kpi({ label, value, sub, tone, hint }) {
  const toneCls = tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : tone === 'ok' ? 'text-emerald-600' : 'text-slate-900'
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-1 text-xs font-medium text-slate-600">
        {label}
        {hint && <span title={hint} className="cursor-help text-slate-300">ⓘ</span>}
      </div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  )
}

export default function CoverageDashboard() {
  const conn = useConnection()
  const connected = isConnected(conn)
  const insight = insightById(INSIGHT_ID)

  const [results, setResults] = useState({})
  const [running, setRunning] = useState(false)
  const [ranAt, setRanAt] = useState(null)
  const [unit, setUnit] = useState('applications')
  const [denom, setDenom] = useState(readDenominators)
  const [editing, setEditing] = useState(false)
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const feeds = useMemo(() => COVERAGE_FEEDS.map(feedById).filter((f) => f && isLoadable(f)), [])

  async function run() {
    if (running) { abortRef.current?.abort(); setRunning(false); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setResults({}); setRunning(true)
    try {
      await loadAllFeeds(feeds, { signal: ctrl.signal, includeRows: true, onResult: (id, r) => setResults((p) => ({ ...p, [id]: r })) })
      setRanAt(new Date())
    } finally { setRunning(false) }
  }

  // Load once when a credential is present, so the page has data on arrival.
  useEffect(() => { if (connected) run() }, [connected]) // eslint-disable-line react-hooks/exhaustive-deps

  const surfaces = useMemo(() => coverageSurfaces(results, denom), [results, denom])
  const overall = overallCoverage(surfaces)
  const split = useMemo(() => governanceSplit(results, unit), [results, unit])
  const totals = splitTotals(split)
  const gaps = knownGaps(results, surfaces)
  const done = Object.values(results).filter((r) => r.status === 'ok' || r.status === 'error')
  const failed = done.filter((r) => r.status === 'error').length

  const shadowApps = results['shadow-ai-top-apps']
  const topApps = shadowApps?.status === 'ok' ? shadowApps.rows || [] : []
  const blind = surfaces.filter((s) => s.state === 'gap').length

  const donutSlices = (split?.slices || []).map((s) => ({ ...s, color: SLICE_COLOR[s.key] || '#94a3b8' }))

  function saveDenoms(next) { setDenom(next); writeDenominators(next); setEditing(false) }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/insights/${INSIGHT_ID}`} className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            01 · {insight?.name}
          </Link>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            Governed vs ungoverned AI
            {ranAt && !running && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Live
              </span>
            )}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">How much of the estate we can see, and how much of what we see is routed through governance.</p>
        </div>
        <div className="flex items-center gap-2">
          {ranAt && <span className="text-xs text-slate-400">as of {ranAt.toLocaleTimeString()}</span>}
          <button onClick={run} disabled={!connected}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 ${running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
            {running
              ? <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>Stop</>
              : <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2v6h-6M3 12a9 9 0 0115-6.7L21 8M3 22v-6h6M21 12a9 9 0 01-15 6.7L3 16" /></svg>Refresh</>}
          </button>
        </div>
      </div>

      {!connected && (
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          <span>No Airia connection. This dashboard reads {feeds.length} live feeds.</span>
          <Link to="/settings" className="font-semibold underline underline-offset-2 hover:no-underline">Go to Settings</Link>
        </div>
      )}

      {running && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-sm text-slate-600">Reading {done.length} of {feeds.length} feeds…</div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-indigo-500 transition-all duration-300" style={{ width: `${feeds.length ? (done.length / feeds.length) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {/* ---- KPI row ---- */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Coverage confidence"
          value={overall.pct != null ? `${overall.pct}%` : '—'}
          sub={overall.pct != null ? `mean of ${overall.measured} measurable surface${overall.measured > 1 ? 's' : ''}` : 'set the estate size to measure'}
          tone={overall.pct == null ? undefined : overall.pct >= 80 ? 'ok' : overall.pct >= 50 ? 'warn' : 'bad'}
          hint="Observed ÷ estate size, averaged across surfaces. No API supplies the estate size, so it is entered below." />
        <Kpi label="Ungoverned share"
          value={totals && totals.total ? `${totals.ungovernedPct.toFixed(totals.ungovernedPct < 10 ? 1 : 0)}%` : '—'}
          sub={totals ? `${nf.format(totals.ungoverned)} of ${nf.format(totals.total)} ${unit === 'applications' ? 'apps' : 'interactions'}` : 'no data yet'}
          tone={totals && totals.ungovernedPct > 30 ? 'bad' : totals && totals.ungovernedPct > 10 ? 'warn' : 'ok'}
          hint={GOVERNANCE_UNITS[unit].blurb} />
        <Kpi label="Shadow AI apps"
          value={shadowApps?.status === 'ok' ? nf.format(shadowApps.total ?? topApps.length) : '—'}
          sub="distinct apps seen in the browser" tone="warn" />
        <Kpi label="Devices reporting"
          value={results['endpoint']?.status === 'ok' ? nf.format((results['endpoint'].rows || []).length) : '—'}
          sub={denom.devices ? `of ${nf.format(denom.devices)} in the fleet` : 'fleet size not set'} />
        <Kpi label="Blind surfaces" value={blind} sub={blind ? 'no data from these' : 'every surface reporting'}
          tone={blind ? 'bad' : 'ok'} />
      </div>

      {/* ---- Signal strip ---- */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Discovery signals</h2>
        <p className="mt-0.5 text-xs text-slate-500">Risk numbers are only as good as the signals feeding them. Every figure on this page is a floor while any surface is a gap.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {surfaces.map((s) => (
            <div key={s.key} className="rounded-lg border border-slate-200 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATE[s.state].dot}`} />
                <span className="truncate text-xs font-medium text-slate-700" title={s.label}>{s.label}</span>
              </div>
              <div className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${STATE[s.state].chip}`}>{STATE[s.state].label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        {/* ---- Donut ---- */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Governed vs ungoverned activity</h2>
              <p className="mt-0.5 text-xs text-slate-500">{GOVERNANCE_UNITS[unit].blurb}</p>
            </div>
            <select value={unit} onChange={(e) => setUnit(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700">
              {Object.entries(GOVERNANCE_UNITS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>

          {!split ? (
            <div className="py-10 text-center text-sm text-slate-400">{connected ? 'No data yet — hit Refresh.' : 'Connect Airia to populate this.'}</div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <Donut slices={donutSlices} size={190}
                centerValue={totals.total ? `${totals.ungovernedPct.toFixed(totals.ungovernedPct < 10 ? 1 : 0)}%` : '—'}
                centerLabel="Ungoverned" />
              <div className="min-w-[16rem] flex-1">
                {donutSlices.map((s) => (
                  <div key={s.key} className="flex items-start gap-2 border-b border-slate-100 py-2 last:border-0">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm text-slate-700">{s.label}</span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                          {nf.format(s.value)}
                          <span className="ml-1 text-xs font-normal text-slate-400">
                            {totals.total ? `${((s.value / totals.total) * 100).toFixed(1)}%` : ''}
                          </span>
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">{s.source}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {GOVERNANCE_UNITS[unit].caveat && (
            <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <span className="font-semibold">Mixed units. </span>{GOVERNANCE_UNITS[unit].caveat}
            </div>
          )}
        </div>

        {/* ---- Top shadow apps ---- */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Top ungoverned apps</h2>
          <p className="mt-0.5 text-xs text-slate-500">Aggregated server-side across all events, not a page sample.</p>
          {topApps.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No shadow AI apps observed.</div>
          ) : (
            <ol className="mt-3 space-y-2.5">
              {topApps.slice(0, 6).map((a, i) => {
                const max = Math.max(...topApps.map((x) => x.eventCount || 0), 1)
                return (
                  <li key={a.sourceApplication || i}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm text-slate-700">{a.sourceApplication || '—'}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">{nf.format(a.uniqueUserCount || 0)} users</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-violet-500" style={{ width: `${((a.eventCount || 0) / max) * 100}%` }} />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{nf.format(a.eventCount || 0)} events</div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* ---- Coverage by surface ---- */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">Coverage by surface</h2>
              <p className="mt-0.5 text-xs text-slate-500">Observed against the estate. A surface with no denominator reports what it saw, not a percentage.</p>
            </div>
            <button onClick={() => setEditing((v) => !v)} className="text-xs font-medium text-indigo-600 hover:underline">
              {editing ? 'Cancel' : 'Set estate size'}
            </button>
          </div>

          {editing && (
            <form className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-slate-50 p-3"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                saveDenoms({ devices: Number(f.get('devices')) || null, users: Number(f.get('users')) || null })
              }}>
              <label className="text-xs text-slate-600">
                <span className="mb-1 block">Devices in fleet</span>
                <input name="devices" type="number" min="1" defaultValue={denom.devices ?? ''} placeholder="e.g. 9"
                  className="w-32 rounded-md border border-slate-300 px-2 py-1 text-sm" />
              </label>
              <label className="text-xs text-slate-600">
                <span className="mb-1 block">Licensed users</span>
                <input name="users" type="number" min="1" defaultValue={denom.users ?? ''} placeholder="e.g. 112"
                  className="w-32 rounded-md border border-slate-300 px-2 py-1 text-sm" />
              </label>
              <button type="submit" className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500">Save</button>
              <p className="w-full text-[11px] text-slate-400">
                Stored in this browser only. No Airia endpoint reports fleet size or licence count, so coverage cannot be computed without it.
              </p>
            </form>
          )}

          <div className="mt-3 space-y-3">
            {surfaces.map((s) => {
              const pct = surfacePct(s)
              return (
                <div key={s.key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm text-slate-700">
                      <span className={`h-1.5 w-1.5 rounded-full ${STATE[s.state].dot}`} />
                      {s.feedId && feedById(s.feedId) && isLoadable(feedById(s.feedId))
                        ? <Link to={`/feeds/${s.feedId}`} className="hover:text-indigo-600 hover:underline">{s.label}</Link>
                        : s.label}
                      {s.sampled && <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-500" title="One page fetched; server-reported total used">sampled</span>}
                    </span>
                    <span className="text-sm tabular-nums text-slate-600">
                      {s.observed == null ? <span className="text-slate-400">no data</span> : (
                        <>
                          {s.floor && <span className="text-slate-400">≥ </span>}
                          {nf.format(s.observed)}
                          <span className="ml-1 text-xs text-slate-400">{s.unit}</span>
                          {pct != null && <span className="ml-2 font-semibold text-slate-800">{pct}%</span>}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${pct == null ? 'bg-slate-300' : pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-400' : 'bg-red-400'}`}
                      style={{ width: pct != null ? `${pct}%` : s.observed ? '100%' : '0%' }} />
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-slate-400">
                    <span>{s.blurb}</span>
                    {s.detail && <span className="text-slate-500">· {s.detail}</span>}
                    {s.error && <span className="text-red-500">· {s.error}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* ---- Known gaps ---- */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Known gaps</h2>
          <p className="mt-0.5 text-xs text-slate-500">Stated, so the numbers above are read as floors.</p>
          {gaps.length === 0 ? (
            <div className="py-8 text-center text-sm text-emerald-600">No gaps — every surface reporting and the estate size is set.</div>
          ) : (
            <ul className="mt-3 space-y-2">
              {gaps.map((g, i) => (
                <li key={i} className="rounded-lg bg-slate-50 px-3 py-2">
                  <div className="text-xs font-medium text-slate-700">
                    {g.feedId && feedById(g.feedId) && isLoadable(feedById(g.feedId))
                      ? <Link to={`/feeds/${g.feedId}`} className="hover:text-indigo-600 hover:underline">{g.label}</Link>
                      : g.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{g.why}</div>
                </li>
              ))}
            </ul>
          )}
          {failed > 0 && (
            <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {failed} feed{failed > 1 ? 's' : ''} failed to load. <Link to="/feeds" className="font-semibold underline">Check the catalog</Link>.
            </div>
          )}
        </div>
      </div>

      <p className="mt-4 text-[11px] text-slate-400">
        Every figure traces to a field in a live response. Counts marked <span className="rounded bg-slate-100 px-1 py-0.5">sampled</span> come from
        a server-reported total alongside a one-page fetch; unmarked counts are complete. Discovery does not walk pagination.
      </p>
    </div>
  )
}
