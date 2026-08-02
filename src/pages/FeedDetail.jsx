import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { feedById, statusTone, formatCell, deriveColumns, isLoadable, relatedFeeds, VERIFY_LABEL } from '../lib/feeds'
import { loadFeed, loadDrill } from '../lib/airia'
import { useConnection, isConnected, tokenStatus, AUTH_LABEL, API_BASE_DEFAULT } from '../lib/connection'

const TONE = {
  ok: 'bg-emerald-50 text-emerald-700',
  bad: 'bg-red-50 text-red-700',
  warn: 'bg-amber-50 text-amber-700',
}

function StatusPill({ value }) {
  const tone = statusTone(value)
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>
      {tone === 'ok' && <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
      {String(value)}
    </span>
  )
}

// Slide-over showing the sub-info behind one row: either a single record
// (audit entry, device detail) or a child list (a repo's scan runs).
function DrillPanel({ feed, row, onClose }) {
  const [state, setState] = useState({ status: 'loading', payload: null, error: null })

  useEffect(() => {
    const ctrl = new AbortController()
    setState({ status: 'loading', payload: null, error: null })
    loadDrill(feed, row, { signal: ctrl.signal })
      .then((payload) => setState({ status: 'done', payload, error: null }))
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error', payload: null, error: e.message }) })
    return () => ctrl.abort()
  }, [feed, row])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const title = row[feed.columns?.[0]?.key] ?? row[feed.drill.rowKey]

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{feed.drill.label}</div>
            <h2 className="truncate text-sm font-semibold text-slate-800">{String(title ?? '—')}</h2>
            <code className="mt-0.5 block truncate font-mono text-[11px] text-slate-400">{feed.drill.path.replace('{id}', String(row[feed.drill.rowKey]))}</code>
          </div>
          <button onClick={onClose} className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {state.status === 'loading' && <div className="text-sm text-slate-500">Loading…</div>}
          {state.status === 'error' && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <div className="text-sm font-medium text-red-800">Could not load</div>
              <p className="mt-1 font-mono text-xs text-red-700">{state.error}</p>
            </div>
          )}
          {state.status === 'done' && state.payload.kind === 'list' && (
            state.payload.data.length === 0
              ? <div className="text-sm text-slate-500">No child records.</div>
              : <div className="space-y-3">
                  <div className="text-xs text-slate-400">{state.payload.data.length} records</div>
                  {state.payload.data.map((r, i) => (
                    <div key={r.id || i} className="rounded-lg border border-slate-200 p-3">
                      <FieldList obj={r} />
                    </div>
                  ))}
                </div>
          )}
          {state.status === 'done' && state.payload.kind === 'record' && <FieldList obj={state.payload.data} />}
        </div>
      </aside>
    </div>
  )
}

// Flat key/value rendering. Nested objects and arrays collapse into <details>
// so a deep execution trace stays readable instead of exploding the panel.
function FieldList({ obj }) {
  if (!obj || typeof obj !== 'object') return <div className="text-sm text-slate-500">{String(obj)}</div>
  const entries = Object.entries(obj)
  if (entries.length === 0) return <div className="text-sm text-slate-500">Empty record.</div>
  return (
    <dl className="space-y-2">
      {entries.map(([k, v]) => {
        const complex = v !== null && typeof v === 'object'
        return (
          <div key={k} className="grid grid-cols-[minmax(0,10rem)_1fr] gap-3 border-b border-slate-50 pb-2 last:border-0">
            <dt className="truncate text-xs font-medium text-slate-500" title={k}>{k}</dt>
            <dd className="min-w-0 text-xs text-slate-700">
              {complex ? (
                <details>
                  <summary className="cursor-pointer text-indigo-600 hover:underline">
                    {Array.isArray(v) ? `${v.length} items` : `${Object.keys(v).length} fields`}
                  </summary>
                  <pre className="mt-1 max-h-64 overflow-auto rounded bg-slate-50 p-2 font-mono text-[11px] leading-relaxed text-slate-700">{JSON.stringify(v, null, 2)}</pre>
                </details>
              ) : <span className="break-words">{formatCell(v)}</span>}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

export default function FeedDetail() {
  const { feedId } = useParams()
  const feed = feedById(feedId)
  const conn = useConnection()
  const connected = isConnected(conn)
  const tok = tokenStatus(conn.token)

  const [state, setState] = useState({ status: 'idle', rows: [], error: null })
  const [nonce, setNonce] = useState(0)
  const [perPage, setPerPage] = useState(25)
  const [page, setPage] = useState(1)
  const [drillRow, setDrillRow] = useState(null)

  const canLoad = Boolean(isLoadable(feed) && connected)

  useEffect(() => {
    if (!canLoad) { setState({ status: 'idle', rows: [], error: null }); return }
    const ctrl = new AbortController()
    setState({ status: 'loading', rows: [], error: null })
    setPage(1)
    loadFeed(feed, { signal: ctrl.signal })
      .then(({ rows, total, auth, failedOver }) => setState({ status: 'done', rows, total, error: null, auth, failedOver }))
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error', rows: [], error: e.message }) })
    return () => ctrl.abort()
  }, [feed, canLoad, nonce])

  // Documented feeds have no pinned columns — derive them from what came back.
  const columns = useMemo(
    () => (feed?.columns?.length ? feed.columns : deriveColumns(state.rows)),
    [feed, state.rows],
  )
  const derived = !feed?.columns?.length && columns.length > 0

  const pageCount = Math.max(1, Math.ceil(state.rows.length / perPage))
  const rows = useMemo(() => state.rows.slice((page - 1) * perPage, page * perPage), [state.rows, page, perPage])
  const siblings = feed ? relatedFeeds(feed) : []

  if (!feed) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="text-sm font-medium text-slate-700">Unknown feed</div>
        <Link to="/feeds" className="mt-2 inline-block text-sm text-indigo-600 hover:underline">Back to Feeds</Link>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-1 text-xs text-slate-400">
        <Link to="/feeds" className="hover:text-slate-600 hover:underline">Feeds</Link>
        <span className="px-1">/</span><span>{feed.group}</span>
        {feed.origin && <><span className="px-1">/</span><span>{feed.origin}</span></>}
      </div>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{feed.name}</h1>
          <p className="mt-0.5 text-sm text-slate-500">{feed.description}</p>
        </div>
        <button onClick={() => setNonce((n) => n + 1)} disabled={!canLoad}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 11-3-6.7M21 4v5h-5" /></svg>
          Refresh
        </button>
      </div>

      {/* Provenance: where this feed's data comes from and how confident we are. */}
      <div className="mb-4 space-y-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-slate-600">Endpoint</span>
          {feed.path ? (
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{feed.method} {feed.path}</code>
          ) : <span className="text-slate-400">not captured</span>}
          {feed.verified === 'live' && <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">{VERIFY_LABEL.live}</span>}
          {feed.verified === 'documented' && <span className="rounded bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700">{VERIFY_LABEL.documented} · not yet called</span>}
          {!feed.verified && <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">Needs capture</span>}
        </div>
        {/* A query may be a function when it depends on "now" — show what this load actually sent. */}
        {feed.query && (
          <div className="text-slate-500">
            <span className="font-medium text-slate-600">Params</span>{' '}
            <code className="font-mono text-[11px]">
              {Object.entries(typeof feed.query === 'function' ? feed.query() : feed.query).map(([k, v]) => `${k}=${v}`).join('&')}
            </code>
            {typeof feed.query === 'function' && <span className="ml-1 text-slate-400">· window computed at load</span>}
          </div>
        )}
        {feed.host && (
          <div className="text-slate-500">
            <span className="font-medium text-slate-600">Host</span>{' '}
            <code className="font-mono text-[11px]">{feed.host(conn.baseUrl || API_BASE_DEFAULT)}</code>
            <span className="ml-1 text-slate-400">· a different service host from the rest of the catalog</span>
          </div>
        )}
        {feed.note && <div className="text-slate-500">{feed.note}</div>}
        {siblings.length > 0 && (
          <div className="text-slate-500">
            <span className="font-medium text-slate-600">Shares this endpoint with</span>{' '}
            {siblings.map((s, i) => (
              <span key={s.id}>
                {i > 0 && ', '}
                <Link to={`/feeds/${s.id}`} className="text-indigo-600 hover:underline">{s.name}</Link>
              </span>
            ))}
          </div>
        )}
      </div>

      {!isLoadable(feed) ? (
        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-8 text-center">
          <div className="text-sm font-medium text-slate-700">No endpoint mapped yet</div>
          <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500">
            {feed.note || 'Open this page in Airia with DevTools recording, export a HAR, and add its path to src/lib/feeds.js.'}
          </p>
        </div>
      ) : !connected ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="text-sm font-medium text-slate-700">Not connected</div>
          <p className="mt-1 text-sm text-slate-500">Add your Airia bearer token in Settings to load this feed.</p>
          <Link to="/settings" className="mt-3 inline-block rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500">Go to Settings</Link>
        </div>
      ) : state.status === 'loading' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading from Airia…</div>
      ) : state.status === 'error' && feed.notFoundMeans && /^404/.test(state.error) ? (
        // A documented 404 is an answer, not a failure — say what it means
        // rather than presenting a working endpoint as broken.
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="text-sm font-medium text-slate-800">Nothing configured</div>
          <p className="mt-1 text-sm text-slate-600">{feed.notFoundMeans}</p>
          <p className="mt-2 font-mono text-xs text-slate-400">{state.error}</p>
        </div>
      ) : state.status === 'error' ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          <div className="text-sm font-medium text-red-800">Could not load this feed</div>
          <p className="mt-1 font-mono text-xs text-red-700">{state.error}</p>
          {tok?.expired && (
            <p className="mt-2 text-sm text-red-700">
              Your token expired. Airia access tokens last ~5 minutes —{' '}
              <Link to="/settings" className="font-semibold underline underline-offset-2">paste a fresh one</Link>.
            </p>
          )}
        </div>
      ) : state.rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Airia returned no rows for this feed.</div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {feed.drill && (
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500">
              Click any row to open <span className="font-medium text-slate-700">{feed.drill.label}</span> —{' '}
              <code className="font-mono">{feed.drill.path}</code>
            </div>
          )}
          {derived && (
            <div className="border-b border-slate-100 bg-sky-50/60 px-4 py-2 text-xs text-sky-800">
              Columns derived from the response — this feed’s field names weren’t confirmed yet. Pin them in <code className="font-mono">src/lib/feeds.js</code> once they look right.
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-slate-200 text-sm text-slate-600">
                  {columns.map((c, i) => (
                    <th key={c.key} className={`whitespace-nowrap px-4 py-3 font-medium ${i > 0 ? 'border-l border-slate-200' : ''}`}>{c.label}</th>
                  ))}
                  {feed.drill && <th className="w-8" aria-label="Open detail" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={r.id || r.deviceId || ri}
                    onClick={feed.drill ? () => setDrillRow(r) : undefined}
                    className={`border-b border-slate-100 last:border-0 hover:bg-slate-50 ${feed.drill ? 'cursor-pointer' : ''}`}>
                    {columns.map((c, ci) => (
                      <td key={c.key} className="max-w-[320px] truncate px-4 py-3 text-sm text-slate-700" title={String(r[c.key] ?? '')}>
                        {c.type === 'status' && r[c.key] != null && r[c.key] !== ''
                          ? <StatusPill value={r[c.key]} />
                          : <span className={ci === 0 ? 'font-medium text-slate-800' : ''}>{formatCell(r[c.key], c.type)}</span>}
                      </td>
                    ))}
                    {feed.drill && (
                      <td className="w-8 pr-3 text-slate-300">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Rows per page</span>
              <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1) }}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm">
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              {/* The pager below walks what's in memory. Discovery fetches ONE
                  server page per feed, so say so when the server reports more. */}
              <span className="text-slate-400">· {state.rows.length} rows loaded</span>
              {state.total != null && state.total > state.rows.length && (
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-700"
                  title="Discovery fetches one page per feed and does not walk pagination">
                  first page of {new Intl.NumberFormat().format(state.total)}
                </span>
              )}
              {state.auth && (
                <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${state.failedOver ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}
                  title={state.failedOver ? 'The preferred credential was rejected; this one worked' : 'Credential used'}>
                  {state.failedOver ? 'failed over to ' : 'via '}{AUTH_LABEL[state.auth]}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                className="rounded-md border border-slate-300 px-3 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40">Previous</button>
              <span className="text-slate-500">Page {page} of {pageCount}</span>
              <button onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page === pageCount}
                className="rounded-md border border-slate-300 px-3 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}

      {drillRow && feed.drill && <DrillPanel feed={feed} row={drillRow} onClose={() => setDrillRow(null)} />}
    </div>
  )
}
