import { Link } from 'react-router-dom'
import { betaById } from '../lib/insightsBeta'
import { ProvenanceSection, ProvenanceProvider } from './Provenance'
import BuildabilityBadge from './Buildability'

// Header + connection banner + progress bar shared by the Insights
// dashboards. (It kept the BetaShell name from when the section was called
// Insights Beta; the section is now simply Insights.)
export default function BetaShell({ betaId, provenanceId, title, subtitle, hook, children, backTo = '/insights', backLabel = 'Insights' }) {
  // Provenance is addressed explicitly, never inherited from betaId. The drill-in
  // pages pass betaId so they get the section's chrome, but their panels are not
  // the parent dashboard's — inheriting made their footer document 14 panels that
  // live on another page.
  const provId = provenanceId ?? null
  const entry = betaById(betaId)
  const { connected, demo, feeds, running, ranAt, run, done } = hook
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {/* The index itself is the top of this section, so it passes backTo={null}. */}
          {backTo && (
            <Link to={backTo} className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
              {backLabel}
            </Link>
          )}
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {title}
            {demo ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Demo data
              </span>
            ) : ranAt && !running && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Live
              </span>
            )}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
          {entry && <p className="mt-0.5 text-xs text-slate-400">Modeled on {entry.source}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Top right, before the run controls: how populatable this page is
              from the data model, independent of whether it loaded today. */}
          <BuildabilityBadge dashboardId={provId} />
          {ranAt && <span className="text-xs text-slate-400">as of {ranAt.toLocaleTimeString()}</span>}
          <button onClick={run} disabled={!connected && !demo}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 ${running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
            {running
              ? <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>Stop</>
              : <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2v6h-6M3 12a9 9 0 0115-6.7L21 8M3 22v-6h6M21 12a9 9 0 01-15 6.7L3 16" /></svg>Refresh</>}
          </button>
        </div>
      </div>

      {demo && (
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          <span><span className="font-semibold">Demo data.</span> Every figure on this page is a fabricated sample record, not a live response. Flip the toggle in the top bar to return to the real feeds.</span>
        </div>
      )}

      {!connected && !demo && (
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
          <span>No Airia connection. This dashboard reads {feeds.length} feeds.</span>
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

      {/* Panels and KPIs inside find their own provenance from this id. */}
      <ProvenanceProvider dashboardId={provId} results={hook.results}>{children}</ProvenanceProvider>

      {/* Every beta dashboard documents itself, from the same model that renders
          the ⓘ beside each panel. */}
      <ProvenanceSection dashboardId={provId} results={hook.results} />

      <p className="mt-4 text-[11px] text-slate-400">
        {demo
          ? 'Demo data is active: every figure on this page is fabricated for layout preview and traces to nothing. Clear demo data to return to live responses.'
          : 'Every figure traces to a field in a live response. Counts from a single page are floors and are labelled; server-reported totals are used where the API supplies them. Widgets the competitor computes from data no Airia feed exposes are shown as gaps, not approximated.'}
      </p>
    </div>
  )
}
