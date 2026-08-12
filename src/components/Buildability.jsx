import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { buildabilityForShell } from '../lib/buildability'

// "How easy is this dashboard to populate from the data model as it stands?"
//
// The badge sits in the header so the answer is visible before any number on the
// page is read. Opening it prints the arithmetic, and where confidence is low it
// lists what would have to change — derived from the gap reasons, the join pairs
// and the feed verification states, so every line names something specific.

const SEV = {
  blocking: { label: 'Blocking', cls: 'bg-red-50 text-red-700 ring-red-200' },
  high: { label: 'High', cls: 'bg-orange-50 text-orange-700 ring-orange-200' },
  medium: { label: 'Medium', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
}
const KIND = {
  'missing-field': 'No field exists',
  'no-shared-key': 'No shared key',
  'unconfirmed-feed': 'Feed unconfirmed',
  'no-endpoint': 'No endpoint',
}

const POP_W = 420
const GAP = 8

function Meter({ score, color }) {
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <span className="block h-full rounded-full transition-[width] duration-700"
        style={{ width: `${score}%`, background: color }} />
    </span>
  )
}

export default function BuildabilityBadge({ dashboardId }) {
  const info = dashboardId ? buildabilityForShell(dashboardId) : null
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const btnRef = useRef(null)
  const popRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect()
      if (!r) return
      const h = popRef.current?.offsetHeight || 420
      const left = Math.max(GAP, Math.min(r.right - POP_W, window.innerWidth - POP_W - GAP))
      let top = r.bottom + GAP
      if (top + h > window.innerHeight - GAP) top = Math.max(GAP, r.top - h - GAP)
      setPos({ left, top })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place) }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => {
      if (btnRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return
      setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  if (!info) return null
  const { score, band, parts, requirements, aggregate, note } = info
  const lowConfidence = score < 60

  return (
    <>
      <button ref={btnRef} type="button" onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Data confidence ${score} of 100 — ${band.label}. Open for detail.`}
        className={`flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 ring-1 transition-colors hover:brightness-95 ${band.chip}`}>
        <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">Data confidence</span>
        <span className="text-sm font-semibold tabular-nums">{score}</span>
        <span className="text-[11px] font-medium">{band.label}</span>
        {lowConfidence && (
          <span className="rounded bg-white/70 px-1 text-[9px] font-bold uppercase">
            {requirements.length || aggregate?.scored.length || ''} to fix
          </span>
        )}
      </button>

      {open && pos && createPortal(
        <div ref={popRef} role="dialog" aria-label={`Data confidence for ${info.name}`}
          style={{ position: 'fixed', left: pos.left, top: pos.top, width: POP_W, zIndex: 100 }}
          className="max-h-[80vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-2xl ring-1 ring-slate-900/5">

          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <div className="text-xs font-semibold text-slate-800">How easy is this to populate?</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{band.blurb}</div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="shrink-0 text-slate-300 hover:text-slate-600">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tabular-nums" style={{ color: band.color }}>{score}</span>
            <span className="text-xs text-slate-400">/ 100</span>
            <span className={`ml-auto rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ${band.chip}`}>{band.label}</span>
          </div>
          <div className="mt-2"><Meter score={score} color={band.color} /></div>
          {note && <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{note}</p>}

          {/* The estate view, when this is the index. */}
          {aggregate && (
            <div className="mt-3 border-t border-slate-100 pt-2.5">
              <div className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">Hardest first</div>
              <div className="flex flex-col gap-1">
                {aggregate.scored.map((d) => (
                  <Link key={d.id} to={`/insights/${d.id}`} onClick={() => setOpen(false)}
                    className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-slate-50">
                    <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">{d.name}</span>
                    <span className="w-24 shrink-0"><Meter score={d.score} color={d.band.color} /></span>
                    <span className="w-7 shrink-0 text-right text-[11px] font-semibold tabular-nums" style={{ color: d.band.color }}>{d.score}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {parts.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2.5">
              <div className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">100 minus</div>
              <div className="flex flex-col gap-1">
                {parts.map((p) => (
                  <div key={p.key} className="flex items-baseline gap-2 text-[11px]">
                    <span className="min-w-0 flex-1 text-slate-600">{p.label}</span>
                    <span className={`shrink-0 font-semibold tabular-nums ${p.points ? 'text-red-600' : 'text-slate-300'}`}>−{p.points}</span>
                    <span className="w-7 shrink-0 text-right text-slate-300">/{p.max}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* The point of the whole badge: when confidence is low, say what would
              fix it, in terms of the specific field, key or endpoint missing. */}
          {requirements.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2.5">
              <div className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                What would make this trustworthy
              </div>
              <ul className="flex flex-col gap-2">
                {requirements.map((r, i) => (
                  <li key={i} className="rounded-lg border border-slate-200 p-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide ring-1 ${SEV[r.severity].cls}`}>{SEV[r.severity].label}</span>
                      <span className="rounded bg-slate-100 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-slate-500">{KIND[r.kind]}</span>
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-800">{r.what}</div>
                    {r.why && <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{r.why}</p>}
                    <p className="mt-1 text-[10px] leading-relaxed text-indigo-700"><span className="font-semibold">Needs: </span>{r.needed}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-3 border-t border-slate-100 pt-2 text-[10px] leading-relaxed text-slate-400">
            This scores whether the data model <em>could</em> populate the page well. Whether the feeds actually
            answered on this run is a different question — the ⓘ beside each panel reports that.
          </p>
        </div>,
        document.body,
      )}
    </>
  )
}
