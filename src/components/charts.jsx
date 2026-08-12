import { useEffect, useRef, useState } from 'react'

// Animated, clickable chart primitives in plain SVG — same dependency-free
// approach as Donut and TrendChart, with two additions the dashboards needed:
// marks grow in on mount (and re-grow when the data changes), and every mark can
// carry a click so a chart doubles as a filter control.
//
// Motion is a transition on the geometry rather than a keyframe animation, so
// `prefers-reduced-motion` can switch it off by simply starting at full size.

export function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

// 0 on the first paint, 1 on the next — so a CSS transition has something to
// animate from. Re-runs whenever `sig` changes, which re-grows the chart when
// the underlying numbers do. Returns 1 immediately when motion is reduced.
function useGrow(sig) {
  const reduced = useReducedMotion()
  const [grown, setGrown] = useState(false)
  const prev = useRef(sig)
  useEffect(() => {
    if (reduced) return undefined
    if (prev.current !== sig) { setGrown(false); prev.current = sig }
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)))
    return () => cancelAnimationFrame(id)
  }, [sig, reduced])
  return reduced ? 1 : (grown ? 1 : 0)
}

const EASE = 'cubic-bezier(.22,.68,.35,1)'
const nf = new Intl.NumberFormat()

/* ------------------------------- sparkline ------------------------------- */

// A line that draws itself left to right. `values` are plotted in order; the
// caller decides what the series means.
export function Sparkline({ values, color = '#6366f1', height = 34, className = '' }) {
  const grow = useGrow(values.join(','))
  const ref = useRef(null)
  const [len, setLen] = useState(0)
  useEffect(() => { if (ref.current) setLen(ref.current.getTotalLength()) }, [values])

  if (!values || values.length < 2) return <div style={{ height }} className={className} />

  const w = 120
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const span = max - min || 1
  const x = (i) => (i / (values.length - 1)) * w
  const y = (v) => height - 3 - ((v - min) / span) * (height - 6)
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = `${path} L${w},${height} L0,${height} Z`

  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={`w-full ${className}`}
      style={{ height }} role="img" aria-label={`Trend, ${values.length} points, latest ${nf.format(values[values.length - 1])}`}>
      <path d={area} fill={color} opacity={grow ? 0.1 : 0} style={{ transition: `opacity 700ms ${EASE}` }} />
      <path ref={ref} d={path} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={len || undefined}
        strokeDashoffset={len ? (1 - grow) * len : undefined}
        style={{ transition: `stroke-dashoffset 900ms ${EASE}` }} />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="2.4" fill={color}
        opacity={grow} style={{ transition: `opacity 400ms ${EASE} 500ms` }} />
    </svg>
  )
}

/* -------------------------------- minibars -------------------------------- */

// Small column series for a KPI card — per-day counts, usually.
export function MiniBars({ values, color = '#6366f1', height = 34, labels }) {
  const grow = useGrow(values.join(','))
  if (!values?.length) return <div style={{ height }} />
  const max = Math.max(...values, 1)
  return (
    <div className="flex items-end gap-[3px]" style={{ height }}>
      {values.map((v, i) => (
        <div key={i} className="min-w-0 flex-1 rounded-sm"
          title={labels?.[i] ? `${labels[i]}: ${nf.format(v)}` : nf.format(v)}
          style={{
            background: color,
            opacity: v ? 0.85 : 0.18,
            height: `${Math.max(grow * (v / max) * 100, v ? 4 : 2)}%`,
            transition: `height 700ms ${EASE} ${i * 24}ms`,
          }} />
      ))}
    </div>
  )
}

/* ---------------------------------- ring ---------------------------------- */

const TAU = Math.PI * 2

// Donut with arcs that sweep in, a hoverable/clickable legend, and an active
// slice that pulls forward while the rest dim. `onSlice` receiving null means
// "clear the filter", which is what clicking the active slice again does.
export function Ring({
  slices, size = 150, thickness = 20, centerValue, centerLabel,
  onSlice, activeKey = null, className = '',
}) {
  const total = slices.reduce((n, s) => n + (s.value || 0), 0)
  const grow = useGrow(`${slices.map((s) => `${s.key}:${s.value}`).join('|')}`)
  const r = (size - thickness) / 2
  const c = size / 2
  const circ = TAU * r

  let offset = 0
  const arcs = slices.map((s) => {
    const frac = total ? (s.value || 0) / total : 0
    const arc = { ...s, frac, dash: frac * circ * grow, offset: offset * grow }
    offset += frac * circ
    return arc
  })

  const dim = activeKey != null
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className={`shrink-0 ${className}`} role="img"
      aria-label={slices.map((s) => `${s.label} ${s.value}`).join(', ')}>
      <circle cx={c} cy={c} r={r} fill="none" stroke="currentColor" strokeWidth={thickness} className="text-slate-100" />
      {arcs.map((a) => {
        const active = activeKey === a.key
        return a.frac > 0 && (
          <circle key={a.key} cx={c} cy={c} r={r} fill="none"
            stroke={a.color} strokeWidth={active ? thickness + 5 : thickness}
            strokeDasharray={`${a.dash} ${circ - a.dash}`}
            strokeDashoffset={-a.offset}
            transform={`rotate(-90 ${c} ${c})`}
            opacity={dim && !active ? 0.32 : 1}
            onClick={onSlice ? () => onSlice(active ? null : a.key) : undefined}
            style={{
              cursor: onSlice ? 'pointer' : undefined,
              transition: `stroke-dasharray 800ms ${EASE}, stroke-dashoffset 800ms ${EASE}, opacity 200ms, stroke-width 160ms`,
            }}>
            <title>{`${a.label}: ${nf.format(a.value || 0)} (${(a.frac * 100).toFixed(1)}%)`}</title>
          </circle>
        )
      })}
      {centerValue != null && (
        <>
          <text x={c} y={c - 1} textAnchor="middle" dominantBaseline="middle"
            className="fill-slate-900 font-semibold" style={{ fontSize: size / 5.6, fontVariantNumeric: 'tabular-nums' }}>
            {centerValue}
          </text>
          {centerLabel && (
            <text x={c} y={c + size / 6.5} textAnchor="middle" dominantBaseline="middle" className="fill-slate-400" style={{ fontSize: 10 }}>
              {centerLabel}
            </text>
          )}
        </>
      )}
    </svg>
  )
}

// The legend beside a Ring — clickable rows that mirror the arc states.
export function RingLegend({ slices, total, onSlice, activeKey, showPct = true }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {slices.map((s) => {
        const active = activeKey === s.key
        const pct = total ? Math.round(((s.value || 0) / total) * 100) : 0
        return (
          <button key={s.key} type="button" disabled={!onSlice}
            onClick={onSlice ? () => onSlice(active ? null : s.key) : undefined}
            className={`flex items-center gap-2 rounded px-1 py-0.5 text-left transition-colors ${onSlice ? 'hover:bg-slate-50' : ''} ${activeKey != null && !active ? 'opacity-45' : ''}`}>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className={`min-w-0 flex-1 truncate text-[11px] ${active ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{s.label}</span>
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-700">{nf.format(s.value || 0)}</span>
            {showPct && <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-slate-400">{pct}%</span>}
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------- v-bars -------------------------------- */

// Column chart with a value above each bar and a light y-axis. Bars grow from
// the baseline and are clickable.
export function VBars({ items, height = 132, onBar, activeKey = null, className = '' }) {
  const grow = useGrow(items.map((i) => `${i.key}:${i.value}`).join('|'))
  const max = Math.max(...items.map((i) => i.value || 0), 1)
  // Deduped: with max === 1 this was [0, 1, 1], which duplicated a React key.
  const ticks = [...new Set([0, Math.round(max / 2), max])]
  const dim = activeKey != null

  return (
    <div className={`flex gap-2 ${className}`}>
      <div className="flex flex-col justify-between py-[2px] text-[9px] tabular-nums text-slate-400" style={{ height }}>
        {[...ticks].reverse().map((t) => <span key={t}>{t}</span>)}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="absolute inset-0 flex flex-col justify-between">
          {ticks.map((t) => <div key={t} className="border-t border-dashed border-slate-100" />)}
        </div>
        <div className="relative flex items-end gap-2" style={{ height }}>
          {items.map((i, idx) => {
            const active = activeKey === i.key
            return (
              <button key={i.key} type="button" disabled={!onBar}
                onClick={onBar ? () => onBar(active ? null : i.key) : undefined}
                title={`${i.label}: ${nf.format(i.value || 0)}`}
                className={`group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 ${onBar ? 'cursor-pointer' : ''}`}>
                <span className={`text-[11px] font-semibold tabular-nums ${active ? 'text-slate-900' : 'text-slate-500'}`}>
                  {i.value ? nf.format(i.value) : ''}
                </span>
                <span className="w-full rounded-t"
                  style={{
                    background: i.color,
                    height: `${Math.max(grow * ((i.value || 0) / max) * 100, i.value ? 3 : 0)}%`,
                    opacity: dim && !active ? 0.35 : 1,
                    outline: active ? `2px solid ${i.color}` : 'none',
                    outlineOffset: 2,
                    transition: `height 700ms ${EASE} ${idx * 60}ms, opacity 200ms`,
                  }} />
              </button>
            )
          })}
        </div>
        <div className="mt-1 flex gap-2">
          {items.map((i) => (
            <span key={i.key} className={`min-w-0 flex-1 truncate text-center text-[10px] ${activeKey === i.key ? 'font-semibold text-slate-700' : 'text-slate-400'}`}>{i.label}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ----------------------------- stacked bars ----------------------------- */

// Rows of stacked segments — composition per item, e.g. how much of each
// dashboard is buildable, partial or a declared gap. Rows share one scale so
// widths are comparable across items, and a 2px surface gap keeps adjacent
// segments from reading as one mark.
export function StackedBars({ items, segments, onRow, activeKey = null, labelWidth = 'w-44', className = '' }) {
  const grow = useGrow(items.map((i) => `${i.key}:${segments.map((s) => i.values[s.key] || 0).join('.')}`).join('|'))
  const max = Math.max(...items.map((i) => segments.reduce((n, s) => n + (i.values[s.key] || 0), 0)), 1)
  const dim = activeKey != null

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {items.map((item, idx) => {
        const total = segments.reduce((n, s) => n + (item.values[s.key] || 0), 0)
        const active = activeKey === item.key
        return (
          <button key={item.key} type="button" disabled={!onRow}
            onClick={onRow ? () => onRow(active ? null : item.key) : undefined}
            className={`flex items-center gap-2 rounded px-1 py-0.5 text-left ${onRow ? 'hover:bg-slate-50' : ''} ${dim && !active ? 'opacity-45' : ''}`}>
            <span className={`${labelWidth} shrink-0 truncate text-[11px] ${active ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
              {item.label}
            </span>
            {/* The outer span takes the flex slot; the inner one carries the
                proportional width. Putting `flex-1` on the bar itself would set
                flex-basis:0 and stretch every row to the same length, which
                would silently stop encoding the total. */}
            <span className="min-w-0 flex-1">
              <span className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-slate-100"
                style={{ width: `${Math.max((total / max) * 100, 2)}%` }}>
                {segments.map((s, si) => {
                  const v = item.values[s.key] || 0
                  return v > 0 && (
                    <span key={s.key} title={`${item.label} — ${s.label}: ${nf.format(v)}`}
                      style={{
                        background: s.color,
                        flexGrow: v,
                        flexBasis: 0,
                        transform: `scaleX(${grow})`,
                        transformOrigin: 'left',
                        transition: `transform 700ms ${EASE} ${idx * 45 + si * 40}ms`,
                      }} />
                  )
                })}
              </span>
            </span>
            <span className="w-8 shrink-0 text-right text-[11px] font-semibold tabular-nums text-slate-600">{nf.format(total)}</span>
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------- h-bars -------------------------------- */

// Ranked horizontal bars — the shape for "top N by X". Widths grow in, rows are
// clickable, and a trailing value column keeps the numbers readable.
export function HBars({ items, onBar, activeKey = null, labelWidth = 'w-28', suffix, className = '' }) {
  const grow = useGrow(items.map((i) => `${i.key}:${i.value}`).join('|'))
  const max = Math.max(...items.map((i) => i.value || 0), 1)
  const dim = activeKey != null

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {items.map((i, idx) => {
        const active = activeKey === i.key
        return (
          <button key={i.key} type="button" disabled={!onBar}
            onClick={onBar ? () => onBar(active ? null : i.key) : undefined}
            className={`flex items-center gap-2 rounded px-1 py-0.5 text-left ${onBar ? 'hover:bg-slate-50' : ''} ${dim && !active ? 'opacity-45' : ''}`}
            title={`${i.label}: ${nf.format(i.value || 0)}`}>
            <span className={`${labelWidth} shrink-0 truncate text-[11px] ${active ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
              {i.icon}{i.label}
            </span>
            <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
              <span className="block h-full rounded-full"
                style={{
                  background: i.color,
                  width: `${grow * ((i.value || 0) / max) * 100}%`,
                  transition: `width 700ms ${EASE} ${idx * 50}ms`,
                }} />
            </span>
            <span className="w-14 shrink-0 text-right text-[11px] font-semibold tabular-nums text-slate-700">
              {nf.format(i.value || 0)}{suffix && <span className="font-normal text-slate-400"> {suffix}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}
