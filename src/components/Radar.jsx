// Radar (spider) chart in plain SVG, same dependency-free approach as Donut.
// axes: [{ label, value 0..1, muted, detail }] — muted marks an axis no feed
// can observe, drawn at zero with a grey label so absence reads as absence.
export default function Radar({ axes, size = 300 }) {
  const cx = size / 2
  const cy = size / 2
  const r = size / 2 - 58
  const pt = (i, v) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2
    return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v]
  }
  const ring = (f) => axes.map((_, i) => pt(i, f).join(',')).join(' ')
  const data = axes.map((ax, i) => pt(i, ax.muted ? 0 : ax.value || 0).join(',')).join(' ')

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full" role="img"
      aria-label={axes.map((a) => `${a.label}: ${a.muted ? 'no signal' : Math.round((a.value || 0) * 100) + '%'}`).join(', ')}>
      {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} points={ring(f)} fill="none" stroke="#e2e8f0" />)}
      {axes.map((ax, i) => {
        const [x, y] = pt(i, 1)
        return <line key={ax.label} x1={cx} y1={cy} x2={x} y2={y} stroke="#e2e8f0" />
      })}
      <polygon points={data} fill="#4f46e5" opacity="0.15" />
      <polygon points={data} fill="none" stroke="#4f46e5" strokeWidth="1.5" strokeLinejoin="round" />
      {axes.map((ax, i) => {
        const [x, y] = pt(i, ax.muted ? 0 : ax.value || 0)
        const [lx, ly] = pt(i, 1.3)
        const anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end'
        return (
          <g key={ax.label}>
            {!ax.muted && (ax.value || 0) > 0 && <circle cx={x} cy={y} r="2.5" fill="#4f46e5" />}
            <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle"
              className={`text-[9px] ${ax.muted ? 'fill-slate-300' : 'fill-slate-500'}`}>
              {ax.label}
              <title>{ax.detail}</title>
            </text>
          </g>
        )
      })}
    </svg>
  )
}
