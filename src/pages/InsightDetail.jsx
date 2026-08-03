import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { INSIGHTS, QUESTIONS, insightById, insightFeeds, readiness } from '../lib/insights'
import { feedById, isLoadable, VERIFY_LABEL } from '../lib/feeds'
import { loadAllFeeds } from '../lib/airia'
import { useConnection, isConnected } from '../lib/connection'
import { ReadinessChip } from './Insights'

const nf = new Intl.NumberFormat()

function FeedRow({ feed, result }) {
  return (
    <tr className="border-b border-slate-100 last:border-0">
      <td className="py-2 pr-3">
        {isLoadable(feed)
          ? <Link to={`/feeds/${feed.id}`} className="text-sm font-medium text-indigo-600 hover:underline">{feed.name}</Link>
          : <span className="text-sm font-medium text-slate-500">{feed.name}</span>}
      </td>
      <td className="py-2 pr-3">
        {feed.path
          ? <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{feed.path}</code>
          : <span className="text-xs text-slate-400">no endpoint</span>}
      </td>
      <td className="py-2 pr-3">
        <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${feed.verified === 'live' ? 'bg-emerald-50 text-emerald-700' : feed.verified === 'documented' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700'}`}>
          {VERIFY_LABEL[feed.verified] || 'Needs capture'}
        </span>
      </td>
      <td className="py-2 text-right">
        {result?.status === 'loading' && <span className="text-xs text-slate-400">loading…</span>}
        {result?.status === 'ok' && (
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${result.count ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
            {nf.format(result.count)} rows
          </span>
        )}
        {result?.status === 'error' && (
          <span className="inline-block max-w-[220px] truncate rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700" title={result.error}>{result.error}</span>
        )}
      </td>
    </tr>
  )
}

export default function InsightDetail() {
  const { insightId } = useParams()
  const insight = insightById(insightId)
  const conn = useConnection()
  const connected = isConnected(conn)

  const [results, setResults] = useState({})
  const [running, setRunning] = useState(false)
  const abortRef = useRef(null)
  useEffect(() => { setResults({}); abortRef.current?.abort() }, [insightId])
  useEffect(() => () => abortRef.current?.abort(), [])

  if (!insight) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm text-slate-500">No insight with id “{insightId}”.</p>
        <Link to="/insights" className="mt-2 inline-block text-sm font-medium text-indigo-600 hover:underline">Back to Insights</Link>
      </div>
    )
  }

  const q = QUESTIONS.find((x) => x.id === insight.question)
  const r = readiness(insight)
  const idx = INSIGHTS.findIndex((i) => i.id === insight.id)
  const prev = INSIGHTS[idx - 1]
  const next = INSIGHTS[idx + 1]
  const loadable = r.feeds.filter(isLoadable)

  async function runSignals() {
    if (running) { abortRef.current?.abort(); setRunning(false); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setResults({})
    setRunning(true)
    try {
      await loadAllFeeds(loadable, { signal: ctrl.signal, onResult: (id, x) => setResults((prev2) => ({ ...prev2, [id]: x })) })
    } finally { setRunning(false) }
  }

  const done = Object.values(results).filter((x) => x.status === 'ok' || x.status === 'error')
  const rowTotal = done.reduce((n, x) => n + (x.count || 0), 0)

  return (
    <div className="max-w-5xl">
      <Link to="/insights" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        Insights
      </Link>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-500">{insight.num}</span>
            <h1 className="text-xl font-semibold">{insight.name}</h1>
            <ReadinessChip state={r.state} label={r.label} />
          </div>
          <p className="mt-1 text-sm text-slate-500">{insight.headline}</p>
          {q && (
            <p className="mt-1 text-xs text-slate-400">
              <span className="font-semibold text-indigo-600">{q.label}</span> · {q.title}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button onClick={runSignals} disabled={!connected || loadable.length === 0}
            className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40 ${insight.dashboard ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50' : 'text-white ' + (running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500')}`}
            title={connected ? `Call the ${loadable.length} feeds this report needs` : 'Connect Airia first'}>
            {running ? 'Stop' : 'Run these signals'}
          </button>
          {insight.dashboard && (
            <Link to={insight.dashboard}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18M7 15l4-5 3 3 5-7" /></svg>
              Open dashboard
            </Link>
          )}
        </div>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        {/* Headline stat from the deck. */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Demo tenant</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{insight.stat.value}</div>
          <div className="mt-1 text-xs text-slate-500">{insight.stat.caption}</div>
          <div className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
            Figures as published in Airia-Discover-Insights — not recomputed here.
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-800">The report</h2>
          <ul className="mt-2 space-y-1.5">
            {insight.report.map((b) => (
              <li key={b} className="flex gap-2 text-sm text-slate-600">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Signals → feeds. The mapping is the point: it says what this report can be built from today. */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Signals</h2>
            <p className="mt-0.5 text-xs text-slate-500">{r.blurb}</p>
          </div>
          {done.length > 0 && (
            <span className="text-xs text-slate-500">
              {done.length} of {loadable.length} checked · <span className="tabular-nums">{nf.format(rowTotal)}</span> rows
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {insight.signals.map((s) => (
            <span key={s.label} className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{s.label}</span>
          ))}
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="pb-2 pr-3 font-medium">Feed</th>
                <th className="pb-2 pr-3 font-medium">Endpoint</th>
                <th className="pb-2 pr-3 font-medium">Catalog status</th>
                <th className="pb-2 text-right font-medium">Last check</th>
              </tr>
            </thead>
            <tbody>
              {insight.allFeeds && (
                <tr className="border-b border-slate-100">
                  <td colSpan={4} className="py-2 text-xs text-slate-500">
                    Depends on the whole catalog — {r.feeds.length} loadable feeds. Running this is the same harvest as
                    {' '}<Link to="/feeds" className="font-medium text-indigo-600 hover:underline">Run all feeds</Link>.
                  </td>
                </tr>
              )}
              {r.feeds.map((f) => <FeedRow key={f.id} feed={f} result={results[f.id]} />)}
            </tbody>
          </table>
        </div>

        {r.missing.length > 0 && (
          <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="font-semibold">Blocked on {r.missing.length} signal{r.missing.length > 1 ? 's' : ''}:</span>{' '}
            {r.missing.map((f) => f.name).join(', ')} — no endpoint captured yet, so this report cannot be built end to end today.
          </div>
        )}
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Methodology</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {insight.method.map((m, n) => (
            <div key={m.step} className="rounded-lg bg-slate-50 p-3">
              <div className="text-[10px] font-semibold text-slate-400">{n + 1}</div>
              <div className="text-xs font-semibold text-slate-700">{m.step}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{m.text}</p>
            </div>
          ))}
        </div>
      </div>

      {insight.note && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          <span className="font-semibold text-slate-700">Note. </span>{insight.note}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-sm">
        {prev
          ? <Link to={`/insights/${prev.id}`} className="text-indigo-600 hover:underline">← {prev.num} {prev.name}</Link>
          : <span />}
        {next && <Link to={`/insights/${next.id}`} className="ml-auto text-indigo-600 hover:underline">{next.num} {next.name} →</Link>}
      </div>
    </div>
  )
}
