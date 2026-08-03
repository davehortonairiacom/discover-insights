// Donut chart in plain SVG. No chart library: one dependency-free component is
// cheaper than pulling a bundle in for two arcs, and it keeps the page
// self-contained.
const TAU = Math.PI * 2

export default function Donut({ slices, size = 200, thickness = 26, centerValue, centerLabel }) {
  const total = slices.reduce((n, s) => n + (s.value || 0), 0)
  const r = (size - thickness) / 2
  const c = size / 2
  const circumference = TAU * r

  let offset = 0
  const arcs = slices.map((s) => {
    const frac = total ? (s.value || 0) / total : 0
    const arc = { ...s, frac, dash: frac * circumference, offset }
    offset += frac * circumference
    return arc
  })

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="shrink-0" role="img"
      aria-label={slices.map((s) => `${s.label} ${s.value}`).join(', ')}>
      <circle cx={c} cy={c} r={r} fill="none" stroke="currentColor" strokeWidth={thickness} className="text-slate-100" />
      {arcs.map((a) => (
        a.frac > 0 && (
          <circle key={a.key} cx={c} cy={c} r={r} fill="none" stroke={a.color} strokeWidth={thickness}
            strokeDasharray={`${a.dash} ${circumference - a.dash}`}
            strokeDashoffset={-a.offset}
            transform={`rotate(-90 ${c} ${c})`}>
            <title>{`${a.label}: ${(a.value || 0).toLocaleString()} (${(a.frac * 100).toFixed(1)}%)`}</title>
          </circle>
        )
      ))}
      {centerValue != null && (
        <>
          <text x={c} y={c - 2} textAnchor="middle" dominantBaseline="middle"
            className="fill-slate-900 text-[26px] font-semibold" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {centerValue}
          </text>
          {centerLabel && (
            <text x={c} y={c + 20} textAnchor="middle" dominantBaseline="middle" className="fill-slate-400 text-[11px]">
              {centerLabel}
            </text>
          )}
        </>
      )}
    </svg>
  )
}
