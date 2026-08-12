import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { feedById } from '../lib/feeds'
import { provenanceFor, componentProv } from '../lib/provenance'

// Where a number came from, shown next to the number.
//
// Everything rendered here is read from `lib/provenance` — the same module the
// methodology document is generated from — plus the feed catalog itself for the
// endpoint and its verification state. Nothing is restated in this component,
// so the tooltip and the document cannot disagree, and neither can drift from
// the catalog.

const VERIFIED = {
  live: { label: 'live', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  documented: { label: 'documented', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
}
const verifiedMeta = (v) => VERIFIED[v] || { label: v ? String(v) : 'no endpoint', cls: 'bg-red-50 text-red-700 ring-red-200' }

// One feed, its fields, and whether Airia's response for it has actually been
// confirmed against a tenant.
function FeedRow({ read }) {
  const feed = feedById(read.feed)
  const meta = verifiedMeta(feed?.verified)
  return (
    <li className="border-b border-slate-100 pb-2 last:border-0 last:pb-0">
      <div className="flex flex-wrap items-baseline gap-1.5">
        {feed ? (
          <Link to={`/feeds/${feed.id}`} className="text-xs font-semibold text-indigo-600 hover:underline">{feed.name}</Link>
        ) : (
          <span className="text-xs font-semibold text-slate-700">{read.feed}</span>
        )}
        <span className={`rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide ring-1 ${meta.cls}`}>{meta.label}</span>
        {feed?.path && <code className="text-[10px] text-slate-400">{feed.method || 'GET'} {feed.path}</code>}
      </div>
      {read.fields?.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {read.fields.map((f) => (
            <code key={f} className="rounded bg-slate-100 px-1 py-px text-[10px] text-slate-600">{f}</code>
          ))}
        </div>
      )}
      {read.note && <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{read.note}</p>}
    </li>
  )
}

function Body({ entry }) {
  return (
    <div className="flex flex-col gap-2.5">
      {entry.what && <p className="text-[11px] leading-relaxed text-slate-600">{entry.what}</p>}

      {entry.reads?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Reads</div>
          <ul className="flex flex-col gap-2">
            {entry.reads.map((r) => <FeedRow key={r.feed} read={r} />)}
          </ul>
        </div>
      )}

      {entry.derivation && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Rule</div>
          <p className="text-[11px] leading-relaxed text-slate-600">{entry.derivation}</p>
        </div>
      )}

      {/* The pan-feed part: these feeds share no identifier, so every join is a
          match rule that can be wrong. Saying which rule is used, and why it
          has to be a rule at all, is the point of this panel. */}
      {entry.joins?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Cross-feed joins</div>
          <ul className="flex flex-col gap-1.5">
            {entry.joins.map((j, i) => (
              <li key={i} className="rounded-md bg-indigo-50/60 px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  <code className="text-indigo-800">{j.left}</code>
                  <span className="text-indigo-400">↔</span>
                  <code className="text-indigo-800">{j.right}</code>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-600"><span className="font-semibold">{j.how}</span>{j.why ? ` — ${j.why}` : ''}</div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {entry.local?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Not from a feed</div>
          <ul className="flex flex-col gap-1">
            {entry.local.map((l, i) => <li key={i} className="text-[10px] leading-relaxed text-violet-700">{l}</li>)}
          </ul>
        </div>
      )}

      {entry.extra?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Off-catalog endpoint</div>
          <ul className="flex flex-col gap-1">
            {entry.extra.map((e, i) => (
              <li key={i} className="text-[10px] leading-relaxed text-slate-600">
                <code className="text-slate-700">{e.url}</code>{e.supplies ? ` — ${e.supplies}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {entry.caveats?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Read with care</div>
          <ul className="flex flex-col gap-1">
            {entry.caveats.map((c, i) => <li key={i} className="text-[10px] leading-relaxed text-amber-700">{c}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}

/* --------------------------- automatic wiring --------------------------- */

// Which dashboard the surrounding panels belong to. BetaShell supplies it, so
// Panel and Kpi can find their own provenance by the title they already render
// — no per-panel wiring, and a panel added later is documented the moment its
// name exists in the model.
const DashboardContext = createContext(null)

export const ProvenanceProvider = ({ dashboardId, children }) => (
  <DashboardContext.Provider value={dashboardId}>{children}</DashboardContext.Provider>
)

// Titles on screen often carry a live count — "Governance ladder · 26 apps",
// "Findings · 12". The model stores the stable name, so the suffix is stripped
// before matching.
const normTitle = (s) => String(s || '').split('·')[0].replace(/\s+/g, ' ').trim().toLowerCase()

function useTitleProvenance(title) {
  const dashboardId = useContext(DashboardContext)
  if (!dashboardId || !title) return null
  const doc = provenanceFor(dashboardId)
  if (!doc) return null
  const want = normTitle(title)
  if (!want) return null
  return doc.components.find((c) => normTitle(c.name) === want) || null
}

// Drop-in ⓘ for a Panel or Kpi that knows only its own title. Renders nothing
// when the surrounding dashboard has no provenance for that title, so it is
// safe to call unconditionally.
export function TitleTip({ title }) {
  const entry = useTitleProvenance(title)
  if (!entry) return null
  return <Tip entry={entry} />
}

// The inline trigger: an ⓘ beside a panel title that opens the provenance for
// that one component.
export function ProvenanceTip({ dashboardId, componentKey, align = 'right' }) {
  const entry = componentProv(dashboardId, componentKey)
  return <Tip entry={entry} align={align} />
}

function Tip({ entry, align = 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  if (!entry) return null

  return (
    <span ref={ref} className="relative inline-flex">
      <button type="button" onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Where "${entry.name}" comes from`}
        title={`${entry.name} — reads ${entry.reads?.map((r) => r.feed).join(', ') || 'no feed'}. Click for fields and joins.`}
        className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${open ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-400 hover:bg-indigo-100 hover:text-indigo-700'}`}>
        i
      </button>
      {open && (
        <div role="dialog" aria-label={`Provenance for ${entry.name}`}
          className={`absolute top-6 z-40 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl ${align === 'right' ? 'right-0' : 'left-0'}`}>
          <div className="mb-2 flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <span className="text-xs font-semibold text-slate-800">{entry.name}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close"
              className="shrink-0 text-slate-300 hover:text-slate-600">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="max-h-[26rem] overflow-y-auto pr-0.5">
            <Body entry={entry} />
          </div>
        </div>
      )}
    </span>
  )
}

// The whole-dashboard methodology, rendered from the same model. Injected by
// BetaShell so every beta dashboard documents itself even where an inline ⓘ has
// not been wired to a particular panel.
export function ProvenanceSection({ dashboardId }) {
  const doc = provenanceFor(dashboardId)
  const [open, setOpen] = useState(false)
  if (!doc) return null

  const feedsUsed = [...new Set(doc.components.flatMap((c) => (c.reads || []).map((r) => r.feed)))]
  const joinCount = doc.components.reduce((n, c) => n + (c.joins?.length || 0), 0)
  const localCount = doc.components.filter((c) => c.local?.length).length

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-white shadow-sm">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left hover:bg-slate-50">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`}><path d="M9 6l6 6-6 6" /></svg>
        <span className="text-sm font-semibold text-slate-800">Where this dashboard&apos;s data comes from</span>
        <span className="text-xs text-slate-400">
          {doc.components.length} components · {feedsUsed.length} feeds · {joinCount} cross-feed join{joinCount === 1 ? '' : 's'}
          {localCount > 0 && ` · ${localCount} with local-only input`}
        </span>
        <span className="ml-auto text-xs font-semibold text-indigo-600">{open ? 'Hide' : 'Show'}</span>
      </button>

      {open && (
        <div className="border-t border-slate-200 px-5 py-4">
          {doc.note && <p className="mb-3 text-xs leading-relaxed text-slate-500">{doc.note}</p>}
          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {doc.components.map((c) => (
              <div key={c.key} className="rounded-lg border border-slate-200 p-3">
                <div className="mb-2 text-xs font-semibold text-slate-800">{c.name}</div>
                <Body entry={c} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
