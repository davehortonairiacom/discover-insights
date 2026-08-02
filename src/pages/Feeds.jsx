import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FEEDS, GROUPS, isLoadable } from '../lib/feeds'
import { loadAllFeeds } from '../lib/airia'
import { useConnection, isConnected } from '../lib/connection'

const nf = new Intl.NumberFormat()

function StatCard({ label, value, sub, tone }) {
  const toneCls = tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : tone === 'ok' ? 'text-emerald-600' : 'text-slate-900'
  const subCls = tone === 'bad' ? 'text-red-500' : tone === 'warn' ? 'text-amber-600' : 'text-slate-400'
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm text-slate-600">{label}</div>
      <div className={`mt-1 text-3xl font-semibold tabular-nums ${toneCls}`}>{value}</div>
      {sub && <div className={`mt-1 text-xs ${subCls}`}>{sub}</div>}
    </div>
  )
}

// Result of the last "Run all" for one feed takes priority over its static state.
function StatusCell({ feed, connected, result }) {
  if (result?.status === 'loading') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>
        Loading
      </span>
    )
  }
  if (result?.status === 'ok') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${result.count === 0 ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>
          {result.count > 0 && <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
          {nf.format(result.count)} rows
        </span>
        {/* One page per feed — never let a page count read as a total. */}
        {result.total != null && result.total > result.count && (
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500" title="Discovery fetches one page per feed and does not walk pagination">
            of {nf.format(result.total)}
          </span>
        )}
        {result.failedOver && (
          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700" title="Preferred credential was rejected here">
            via {result.auth === 'bearer' ? 'bearer' : 'API key'}
          </span>
        )}
      </span>
    )
  }
  if (result?.status === 'error') {
    return <span className="inline-flex max-w-[220px] truncate rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700" title={result.error}>{result.error}</span>
  }
  if (!feed.verified) return <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Needs capture</span>
  if (feed.verified === 'documented') return <span className="inline-flex items-center rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">Documented</span>
  return connected
    ? <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Ready</span>
    : <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Verified · not connected</span>
}

export default function Feeds() {
  const conn = useConnection()
  const connected = isConnected(conn)
  const [tab, setTab] = useState('All')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [runWith, setRunWith] = useState('auto')

  // "Run all feeds" — hits every loadable endpoint and records what came back.
  const [results, setResults] = useState({})
  const [running, setRunning] = useState(false)
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const loadable = FEEDS.filter(isLoadable)

  async function runAll() {
    if (running) { abortRef.current?.abort(); setRunning(false); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setResults({})
    setRunning(true)
    try {
      await loadAllFeeds(loadable, {
        signal: ctrl.signal,
        authOnly: runWith === 'auto' ? undefined : runWith,
        onResult: (id, r) => setResults((prev) => ({ ...prev, [id]: r })),
      })
    } finally {
      setRunning(false)
    }
  }

  const done = Object.values(results).filter((r) => r.status === 'ok' || r.status === 'error')
  const okCount = done.filter((r) => r.status === 'ok').length
  const errCount = done.filter((r) => r.status === 'error').length
  const rowTotal = done.reduce((n, r) => n + (r.count || 0), 0)
  const byAuth = done.reduce((acc, r) => { if (r.auth) acc[r.auth] = (acc[r.auth] || 0) + 1; return acc }, {})
  const failedOverCount = done.filter((r) => r.failedOver).length

  // Status filter — run outcomes take priority over the static verification state,
  // so "Failed" means "failed in the last run", not "unverified".
  const STATUS_MATCH = {
    all: () => true,
    failed: (f, r) => r?.status === 'error',
    ok: (f, r) => r?.status === 'ok',
    empty: (f, r) => r?.status === 'ok' && r.count === 0,
    live: (f) => f.verified === 'live',
    documented: (f) => f.verified === 'documented',
    uncaptured: (f) => !f.verified,
  }

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return FEEDS.filter((f) =>
      (tab === 'All' || f.group === tab)
      && STATUS_MATCH[status](f, results[f.id])
      && (!term || f.name.toLowerCase().includes(term) || f.description.toLowerCase().includes(term)))
  }, [tab, q, status, results]) // eslint-disable-line react-hooks/exhaustive-deps

  const statusCount = (k) => FEEDS.filter((f) => STATUS_MATCH[k](f, results[f.id])).length

  const live = FEEDS.filter((f) => f.verified === 'live').length
  const documented = FEEDS.filter((f) => f.verified === 'documented').length
  const uncaptured = FEEDS.filter((f) => !f.verified).length
  const groupsInUse = GROUPS.filter((g) => FEEDS.some((f) => f.group === g))

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Feeds</h1>
          <p className="mt-0.5 text-sm text-slate-500">Airia audit, security, and discovery feeds.</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Pinning a credential is how the two get compared head to head. */}
          <select value={runWith} onChange={(e) => setRunWith(e.target.value)} disabled={running}
            title="Which credential to run with"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 disabled:opacity-50">
            <option value="auto">Auto (fail over)</option>
            <option value="bearer">Bearer only</option>
            <option value="apikey">API key only</option>
          </select>
          <button onClick={runAll} disabled={!connected}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 ${running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}
            title={connected ? `Call all ${loadable.length} mapped endpoints` : 'Connect Airia first'}>
            {running ? (
              <>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>
                Stop
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l14 9-14 9V3z" /></svg>
                Run all feeds
              </>
            )}
          </button>
          <Link to="/settings" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            {connected ? 'Settings' : 'Connect Airia'}
          </Link>
        </div>
      </div>

      {/* Live progress for the run — counts, and which endpoints failed. */}
      {(running || done.length > 0) && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-slate-600">
              {running ? 'Running' : 'Finished'} · {done.length} of {loadable.length} endpoints
              {okCount > 0 && <span className="text-emerald-600"> · {okCount} ok</span>}
              {errCount > 0 && <span className="text-red-600"> · {errCount} failed</span>}
              {rowTotal > 0 && <span className="text-slate-400"> · {nf.format(rowTotal)} rows fetched (first page each)</span>}
            </span>
            <span className="flex flex-wrap items-center gap-2 text-xs">
              {byAuth.bearer > 0 && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">{byAuth.bearer} via bearer</span>}
              {byAuth.apikey > 0 && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">{byAuth.apikey} via API key</span>}
              {failedOverCount > 0 && <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">{failedOverCount} failed over</span>}
              {!running && errCount > 0 && status !== 'failed' && (
                <button onClick={() => setStatus('failed')} className="font-medium text-indigo-600 hover:underline">Show only failures</button>
              )}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-indigo-500 transition-all duration-300" style={{ width: `${loadable.length ? (done.length / loadable.length) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {!connected && (
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          <span>No Airia connection. Add your bearer token in Settings to load these feeds.</span>
          <Link to="/settings" className="font-semibold underline underline-offset-2 hover:no-underline">Go to Settings</Link>
        </div>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Verified live" value={live} sub="Called successfully against the API" tone="ok" />
        <StatCard label="Documented" value={documented} sub="Path from se-skills, fields unconfirmed" />
        <StatCard label="Needs capture" value={uncaptured} sub="No endpoint known yet" tone="warn" />
      </div>

      <div className="mb-4 flex flex-wrap gap-1">
        {['All', ...groupsInUse].map((g) => (
          <button key={g} onClick={() => setTab(g)}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${tab === g ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
            {g}
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[16rem] flex-1 sm:max-w-md">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" strokeLinecap="round" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search feeds…" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
        </div>

        <select value={status} onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100">
          <option value="all">All statuses ({FEEDS.length})</option>
          <option value="failed">Failed in last run ({statusCount('failed')})</option>
          <option value="ok">Loaded OK ({statusCount('ok')})</option>
          <option value="empty">Loaded but empty ({statusCount('empty')})</option>
          <option value="live">Verified live ({statusCount('live')})</option>
          <option value="documented">Documented, unconfirmed ({statusCount('documented')})</option>
          <option value="uncaptured">Not documented ({statusCount('uncaptured')})</option>
        </select>

        {status !== 'all' && (
          <button onClick={() => setStatus('all')} className="text-xs text-indigo-600 hover:underline">Clear filter</button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">No feeds match “{q}”.</div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr className="border-b border-slate-200 text-sm text-slate-600">
                  <th className="px-4 py-3 font-medium">Feed</th>
                  <th className="border-l border-slate-200 px-4 py-3 font-medium">Group</th>
                  <th className="border-l border-slate-200 px-4 py-3 font-medium">Origin</th>
                  <th className="border-l border-slate-200 px-4 py-3 font-medium">Endpoint</th>
                  <th className="border-l border-slate-200 px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/feeds/${f.id}`} className="text-sm font-medium text-indigo-600 hover:underline">{f.name}</Link>
                      <div className="mt-0.5 line-clamp-1 text-xs text-slate-400">{f.description}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{f.group}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{f.origin || '—'}</td>
                    <td className="px-4 py-3">
                      {isLoadable(f)
                        ? <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{f.path}</code>
                        : <span className="text-xs text-slate-400">—</span>}
                    </td>
                    <td className="px-4 py-3"><StatusCell feed={f} connected={connected} result={results[f.id]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
