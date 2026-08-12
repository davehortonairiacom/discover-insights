// Shared dashboard furniture: the panel card, the gap callout and the bar.
//
// This file used to export a DashShell that framed the old Insights section's
// per-report dashboards. That section is gone; these three are used across every
// surviving page, so the file remains as a small shared-UI module.
import { TitleTip } from './Provenance'

// Header + connection banner + progress bar shared by the insight dashboards.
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
            {typeof title === 'string' && <TitleTip title={title} role="panel" />}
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
