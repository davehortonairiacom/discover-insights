import { Link, useLocation } from 'react-router-dom'

// Header, connection banner and tab strip shared by the three Shadow AI
// dashboard screens. Same conventions as BetaShell — demo/live badge, refresh,
// feed-progress bar — but the three screens read one feed union, so they sit
// under a tab strip rather than linking back to a catalog.
const TABS = [
  { to: '/dashboard', label: 'Discovery' },
  { to: '/dashboard/posture', label: 'Executive overview' },
  { to: '/dashboard/trends', label: 'Progress & trends' },
]

export default function ShadowShell({ title, subtitle, hook, children }) {
  const { connected, demo, feeds, running, ranAt, run, done } = hook
  const { pathname } = useLocation()

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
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
        </div>
        <div className="flex items-center gap-2">
          {ranAt && <span className="text-xs text-slate-400">as of {ranAt.toLocaleTimeString()}</span>}
          <button onClick={run} disabled={!connected && !demo}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 ${running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
            {running
              ? <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>Stop</>
              : <><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2v6h-6M3 12a9 9 0 0115-6.7L21 8M3 22v-6h6M21 12a9 9 0 01-15 6.7L3 16" /></svg>Refresh</>}
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-0.5 rounded-lg bg-slate-100 p-0.5">
        {TABS.map((t) => {
          const active = pathname === t.to
          return (
            <Link key={t.to} to={t.to}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {t.label}
            </Link>
          )
        })}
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
          <span>No Airia connection. These screens read {feeds.length} feeds.</span>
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
        {demo
          ? 'Demo data is active: every figure on these screens is fabricated for layout preview and traces to nothing. Clear demo data to return to live responses.'
          : 'Every figure traces to a field in a live response. Tiles the design calls for that no Airia feed can supply are marked as gaps rather than approximated — period-over-period movement is the main one, because no run-over-run baseline is stored yet.'}
      </p>
    </div>
  )
}

const TONE = { bad: 'text-red-600', warn: 'text-amber-600', ok: 'text-emerald-600' }

// The KPI card. Where the design shows a sparkline and a "vs. last period"
// delta, this renders the reason there isn't one: nothing stores a baseline, so
// a trend would have to be invented. `share` draws the in-card meter when the
// value is a proportion of something real.
export function StatCard({ label, value, sub, tone, hint, share, gap, delta }) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-1.5">
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        {hint && <span title={hint} className="cursor-help text-slate-300">ⓘ</span>}
      </div>
      <div className={`mt-1 text-3xl font-semibold tabular-nums ${TONE[tone] || 'text-slate-900'}`}>
        {value ?? '—'}
      </div>
      {share != null && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${tone === 'bad' ? 'bg-red-500' : tone === 'warn' ? 'bg-amber-500' : tone === 'ok' ? 'bg-emerald-500' : 'bg-indigo-500'}`}
            style={{ width: `${Math.min(100, Math.max(0, share))}%` }} />
        </div>
      )}
      {delta && <div className="mt-1.5">{delta}</div>}
      <div className="mt-1.5 flex-1 text-[11px] text-slate-400">{sub}</div>
      {gap && (
        <div className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] text-amber-700">{gap}</div>
      )}
    </div>
  )
}

// A tile the design asks for that no feed can fill. Stated plainly and in the
// layout position it would occupy, so the shape of the screen is honest about
// what is missing instead of quietly dropping it.
export function GapTile({ title, why, children }) {
  return (
    <div className="flex flex-col rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-4">
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-amber-600"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>
        <span className="text-xs font-semibold text-amber-900">{title}</span>
      </div>
      <p className="mt-1.5 flex-1 text-[11px] leading-relaxed text-amber-800">{why}</p>
      {children}
    </div>
  )
}
