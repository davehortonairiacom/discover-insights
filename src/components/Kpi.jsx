import { TitleTip, useHasTitleProvenance } from './Provenance'

// KPI stat card shared by the insight dashboards.
export default function Kpi({ label, value, sub, tone, hint }) {
  const toneCls = tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : tone === 'ok' ? 'text-emerald-600' : 'text-slate-900'
  // Where provenance exists it supersedes the old hint glyph — the caveats it
  // lists already carry what the hint said, and two info icons side by side just
  // ask the reader which one to trust. Cards with no provenance keep theirs.
  const documented = useHasTitleProvenance(typeof label === 'string' ? label : null, 'kpi')
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-1 text-xs font-medium text-slate-600">
        <span title={hint || undefined}>{label}</span>
        {hint && !documented && <span title={hint} className="cursor-help text-slate-300">ⓘ</span>}
        {typeof label === 'string' && <TitleTip title={label} role="kpi" />}
      </div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${toneCls}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  )
}
