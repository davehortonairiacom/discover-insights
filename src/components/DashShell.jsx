import { Link } from 'react-router-dom'
import { insightById } from '../lib/insights'
import { TitleTip } from './Provenance'

// Header + connection banner + progress bar shared by the insight dashboards.
export default function DashShell({ insightId, title, subtitle, hook, children }) {
  const insight = insightById(insightId)
  const { connected, feeds, running, ranAt, run, done } = hook
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/insights/${insightId}`} className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            {insight?.num} · {insight?.name}
          </Link>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {title}
            {ranAt && !running && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Live
              </span>
            )}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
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

      {children}

      <p className="mt-4 text-[11px] text-slate-400">
        Every figure traces to a field in a live response. Counts from a single page are floors and are labelled; server-reported totals are used where the API supplies them. Discovery does not walk pagination.
      </p>
    </div>
  )
}

// Small shared bits used across the dashboard pages.
export function Panel({ title, sub, right, children, className = '' }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {/* The tip finds its own provenance from the title, so no panel has to
              be wired by hand and a new panel is documented as soon as its name
              exists in the model. */}
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            {title}
            {typeof title === 'string' && <TitleTip title={title} />}
          </h2>
          {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  )
}

export function GapNote({ children }) {
  return (
    <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <span className="font-semibold">Gap. </span>{children}
    </div>
  )
}

export function Bar({ value, max, className = 'bg-indigo-500' }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${className}`} style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </div>
  )
}
