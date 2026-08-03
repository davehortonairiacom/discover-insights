import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { INSIGHTS, QUESTIONS, PIPELINE, JOIN_KEYS, insightsByQuestion, insightFeeds, readiness } from '../lib/insights'
import { isLoadable } from '../lib/feeds'
import { loadAllFeeds } from '../lib/airia'
import { useConnection, isConnected } from '../lib/connection'

const nf = new Intl.NumberFormat()

const TONE = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-red-50 text-red-700',
}

export function ReadinessChip({ state, label, className = '' }) {
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${TONE[state === 'ready' ? 'ok' : state === 'partial' ? 'warn' : 'bad']} ${className}`}>{label}</span>
}

// What the last signal run actually returned for this insight: how many of its
// feeds came back with rows. Silent until a run has happened.
function dataChip(feeds, results) {
  const seen = feeds.map((f) => results[f.id]).filter(Boolean)
  if (seen.length === 0) return null
  const withRows = seen.filter((r) => r.status === 'ok' && r.count > 0).length
  const failed = seen.filter((r) => r.status === 'error').length
  const rows = seen.reduce((n, r) => n + (r.count || 0), 0)
  const tone = failed ? 'bad' : withRows === feeds.length ? 'ok' : 'warn'
  return { tone, text: `${withRows}/${feeds.length} feeds with data`, rows, failed }
}

function InsightCard({ insight, results }) {
  const r = readiness(insight)
  const d = dataChip(r.feeds, results)
  return (
    <Link to={`/insights/${insight.id}`}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-indigo-300">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-500">{insight.num}</span>
        <span className="min-w-0 flex-1 text-sm font-semibold text-slate-800 group-hover:text-indigo-700">{insight.name}</span>
        {insight.dashboard && (
          <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700" title="A live dashboard is built for this report">
            Dashboard
          </span>
        )}
        <ReadinessChip state={r.state} label={r.label} />
      </div>
      <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">{insight.headline}</p>

      <div className="mt-3 flex flex-wrap gap-1">
        {insight.signals.map((s) => (
          <span key={s.label} className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{s.label}</span>
        ))}
      </div>

      <div className="mt-3 flex items-end justify-between gap-2 border-t border-slate-100 pt-2">
        <div className="min-w-0">
          <div className="text-lg font-semibold tabular-nums text-slate-900">{insight.stat.value}</div>
          <div className="line-clamp-1 text-[11px] text-slate-400" title={insight.stat.caption}>{insight.stat.caption}</div>
        </div>
        {d && (
          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${TONE[d.tone]}`} title={`${nf.format(d.rows)} rows${d.failed ? ` · ${d.failed} failed` : ''}`}>
            {d.text}
          </span>
        )}
      </div>
    </Link>
  )
}

export default function Insights() {
  const conn = useConnection()
  const connected = isConnected(conn)
  const [results, setResults] = useState({})
  const [running, setRunning] = useState(false)
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  // Every feed any insight depends on, once.
  const signalFeeds = useMemo(() => {
    const map = new Map()
    for (const i of INSIGHTS) for (const f of insightFeeds(i)) if (isLoadable(f)) map.set(f.id, f)
    return [...map.values()]
  }, [])

  async function runSignals() {
    if (running) { abortRef.current?.abort(); setRunning(false); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setResults({})
    setRunning(true)
    try {
      await loadAllFeeds(signalFeeds, { signal: ctrl.signal, onResult: (id, r) => setResults((prev) => ({ ...prev, [id]: r })) })
    } finally { setRunning(false) }
  }

  const done = Object.values(results).filter((r) => r.status === 'ok' || r.status === 'error')
  const byState = INSIGHTS.reduce((acc, i) => { const s = readiness(i).state; acc[s] = (acc[s] || 0) + 1; return acc }, {})

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Insights</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Fifteen audit reports built from feeds the platform already captures — grouped by the four questions an audit committee asks in.
          </p>
        </div>
        <button onClick={runSignals} disabled={!connected}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 ${running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}
          title={connected ? `Call the ${signalFeeds.length} feeds these reports depend on` : 'Connect Airia first'}>
          {running
            ? <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>Stop</>
            : <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l14 9-14 9V3z" /></svg>Check signals</>}
        </button>
      </div>

      {(running || done.length > 0) && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="text-sm text-slate-600">
            {running ? 'Checking' : 'Checked'} · {done.length} of {signalFeeds.length} signal feeds
            <span className="text-emerald-600"> · {done.filter((r) => r.status === 'ok' && r.count > 0).length} returning data</span>
            {done.some((r) => r.status === 'error') && <span className="text-red-600"> · {done.filter((r) => r.status === 'error').length} failed</span>}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-indigo-500 transition-all duration-300" style={{ width: `${signalFeeds.length ? (done.length / signalFeeds.length) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {!connected && (
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          <span>Readiness below is derived from the feed catalog. Connect Airia to check which signals actually return data.</span>
          <Link to="/settings" className="font-semibold underline underline-offset-2 hover:no-underline">Go to Settings</Link>
        </div>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[['ready', 'Ready', 'Every signal verified live'], ['partial', 'Partial', 'Some signals documented, unconfirmed'], ['gap', 'Blocked', 'A signal has no endpoint yet']].map(([k, label, sub]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-sm text-slate-600">{label}</div>
            <div className={`mt-1 text-3xl font-semibold tabular-nums ${k === 'ready' ? 'text-emerald-600' : k === 'partial' ? 'text-amber-600' : 'text-red-600'}`}>{byState[k] || 0}</div>
            <div className="mt-1 text-xs text-slate-400">{sub}</div>
          </div>
        ))}
      </div>

      {QUESTIONS.map((q) => (
        <section key={q.id} className="mb-6">
          <div className="mb-2 flex flex-wrap items-baseline gap-2">
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">{q.label}</span>
            <h2 className="text-sm font-semibold text-slate-800">{q.title}</h2>
            <span className="text-xs text-slate-400">{q.blurb}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {insightsByQuestion(q.id).map((i) => <InsightCard key={i.id} insight={i} results={results} />)}
          </div>
        </section>
      ))}

      {/* How every report is built — the shared pipeline and the joins it needs. */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">One pattern, fifteen reports</h2>
        <p className="mt-0.5 text-xs text-slate-500">Every report runs the same five steps over a different join of signals.</p>
        <ol className="mt-3 flex flex-wrap gap-2">
          {PIPELINE.map((p, n) => (
            <li key={p.step} className="flex min-w-[9rem] flex-1 flex-col rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-[10px] font-semibold text-slate-400">{n + 1}</span>
              <span className="text-xs font-semibold text-slate-700">{p.step}</span>
              <span className="mt-0.5 text-[11px] text-slate-500">{p.text}</span>
            </li>
          ))}
        </ol>
        <h3 className="mt-4 text-xs font-semibold text-slate-600">The join keys that make correlation possible</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {JOIN_KEYS.map((j) => (
            <span key={j.key} className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-500">
              <span className="font-medium text-slate-700">{j.key}</span> · {j.how}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
