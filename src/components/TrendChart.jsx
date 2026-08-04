// Cumulative trend chart in plain SVG, same dependency-free approach as Donut.
// Points: [{ date: Date, value: number }] — already cumulative, sorted by date.
export default function TrendChart({ points, height = 160, color = '#4f46e5', label }) {
  if (!points?.length) return <div className="py-8 text-center text-sm text-slate-400">No events to plot.</div>

  const w = 640
  const pad = { top: 10, right: 12, bottom: 22, left: 40 }
  const iw = w - pad.left - pad.right
  const ih = height - pad.top - pad.bottom
  const t0 = points[0].date.getTime()
  const t1 = points[points.length - 1].date.getTime() || t0 + 1
  const max = Math.max(...points.map((p) => p.value), 1)

  const x = (t) => pad.left + (t1 === t0 ? iw : ((t - t0) / (t1 - t0)) * iw)
  const y = (v) => pad.top + ih - (v / max) * ih
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date.getTime()).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${path} L${x(t1).toFixed(1)},${y(0)} L${x(t0).toFixed(1)},${y(0)} Z`
  const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label={label}>
      {[0.5, 1].map((f) => (
        <g key={f}>
          <line x1={pad.left} x2={w - pad.right} y1={y(max * f)} y2={y(max * f)} stroke="#e2e8f0" strokeDasharray="3 3" />
          <text x={pad.left - 6} y={y(max * f) + 3} textAnchor="end" className="fill-slate-400 text-[10px]">{Math.round(max * f)}</text>
        </g>
      ))}
      <path d={area} fill={color} opacity="0.08" />
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(t1)} cy={y(points[points.length - 1].value)} r="3" fill={color} />
      <text x={pad.left} y={height - 6} className="fill-slate-400 text-[10px]">{fmt(t0)}</text>
      <text x={w - pad.right} y={height - 6} textAnchor="end" className="fill-slate-400 text-[10px]">{fmt(t1)}</text>
    </svg>
  )
}
