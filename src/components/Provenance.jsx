import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { feedById } from '../lib/feeds'
import { provenanceFor, componentProv } from '../lib/provenance'
import { verifyRead, verifyFeedClaim, FIELD_STATE } from '../lib/verify'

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
// One feed, its fields, and — where a response is in hand — what that response
// actually contained. The declared `verified` flag is a claim; the badge beside
// it is the observation, and a disagreement is called out rather than smoothed.
function FeedRow({ read, results }) {
  const feed = feedById(read.feed)
  const meta = verifiedMeta(feed?.verified)
  const seen = results ? verifyRead(read, results) : null
  const claim = feed && results ? verifyFeedClaim(feed, results) : null
  const byField = new Map((seen?.fields || []).map((f) => [f.field, f]))

  const OBSERVED = {
    ok: { label: 'answered', cls: 'text-emerald-700' },
    empty: { label: 'answered, 0 rows', cls: 'text-amber-700' },
    error: { label: 'request failed', cls: 'text-red-700' },
    'not-loaded': { label: 'not requested this run', cls: 'text-slate-400' },
  }
  const obs = seen ? OBSERVED[seen.feedState] : null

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

      {obs && (
        <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 text-[10px]">
          <span className={obs.cls}>{obs.label}</span>
          {seen.feedState === 'ok' && (
            <span className="text-slate-400">
              {seen.rows.toLocaleString()} rows{seen.total != null ? ` of ${seen.total.toLocaleString()} reported` : ''}
            </span>
          )}
          {seen.demo && <span className="rounded bg-amber-50 px-1 text-[9px] font-bold uppercase text-amber-700">fabricated</span>}
          {claim && claim.agrees === false && (
            <span className="rounded bg-red-50 px-1 text-[9px] font-bold uppercase text-red-700"
              title={`The catalog declares this feed ${claim.declared}, but this run observed ${claim.observed}.`}>
              catalog says {claim.declared}
            </span>
          )}
        </div>
      )}

      {read.fields?.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {read.fields.map((f) => {
            const v = byField.get(f)
            const st = v ? FIELD_STATE[v.state] : null
            return (
              <span key={f} className="inline-flex items-center gap-0.5">
                <code className="rounded bg-slate-100 px-1 py-px text-[10px] text-slate-600">{f}</code>
                {st && (
                  <span className={`rounded px-1 text-[9px] font-bold ring-1 ${st.cls}`}
                    title={`${v.matched && v.matched !== f ? `matched \`${v.matched}\` — ` : ''}${v.why}`}>
                    {st.label}
                  </span>
                )}
              </span>
            )
          })}
        </div>
      )}
      {read.note && <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{read.note}</p>}
    </li>
  )
}

function Body({ entry, results }) {
  return (
    <div className="flex flex-col gap-2.5">
      {entry.what && <p className="text-[11px] leading-relaxed text-slate-600">{entry.what}</p>}

      {entry.reads?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Reads</div>
          <ul className="flex flex-col gap-2">
            {entry.reads.map((r) => <FeedRow key={r.feed} read={r} results={results} />)}
          </ul>
        </div>
      )}

      {/* Some panels describe the catalog rather than a tenant. They get the same
          treatment as Reads, so the absence of an endpoint reads as a fact about
          the panel rather than as missing documentation. */}
      {entry.sources?.length > 0 && (
        <div>
          <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Reads — no API call</div>
          <ul className="flex flex-col gap-2">
            {entry.sources.map((src) => (
              <li key={src.path} className="border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <code className="text-[11px] font-semibold text-violet-700">{src.path}</code>
                  <span className="rounded bg-violet-50 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-violet-200">in repo</span>
                </div>
                {src.fields?.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {src.fields.map((f) => <code key={f} className="rounded bg-slate-100 px-1 py-px text-[10px] text-slate-600">{f}</code>)}
                  </div>
                )}
                {src.note && <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{src.note}</p>}
              </li>
            ))}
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
const DashboardContext = createContext({ dashboardId: null, results: null })

export const ProvenanceProvider = ({ dashboardId, results, children }) => (
  <DashboardContext.Provider value={{ dashboardId, results }}>{children}</DashboardContext.Provider>
)

// The responses this run actually loaded, so a tip can verify its own claims.
const useResults = () => useContext(DashboardContext).results

// Titles on screen often carry a live count — "Governance ladder · 26 apps",
// "Findings · 12". The model stores the stable name, so the suffix is stripped
// before matching.
const normTitle = (s) => String(s || '').split('·')[0].replace(/\s+/g, ' ').trim().toLowerCase()

// A KPI and a panel on the same screen often carry the same words — "Inactive
// admins" as a count and again as the list beneath it — while the model
// distinguishes them ("Inactive admins" vs "Inactive admins — list"). Title
// alone cannot tell them apart, so the caller says which role it is and the
// lookup prefers a component whose key matches that role. Without this the panel
// binds to the KPI's entry and the panel's own entry is unreachable.
const roleOf = (key) => (/^kpi-/.test(key) ? 'kpi' : /^panel-/.test(key) ? 'panel' : null)
const baseName = (s) => normTitle(s).replace(/\s+[—–-]\s+(list|table|detail)$/, '').trim()

function useTitleProvenance(title, role = null) {
  const { dashboardId } = useContext(DashboardContext)
  if (!dashboardId || !title) return null
  const doc = provenanceFor(dashboardId)
  if (!doc) return null
  const want = normTitle(title)
  if (!want) return null

  // Exact name first. Then, for a caller that named its role: prefer an exact
  // hit of that role, else the entry that differs only by a "— list"/"— table"
  // suffix. A wrong-role exact hit is kept only when no role-matching entry
  // exists at all, so a tip is never lost — just re-pointed when it was wrong.
  let hits = doc.components.filter((c) => normTitle(c.name) === want)
  if (role) {
    const exactForRole = hits.filter((c) => roleOf(c.key) === role)
    if (exactForRole.length) {
      hits = exactForRole
    } else {
      const suffixed = doc.components.filter((c) => baseName(c.name) === want && roleOf(c.key) === role)
      if (suffixed.length) hits = suffixed
    }
  }

  // Titles are the lookup key, so a duplicate silently binds the wrong
  // provenance to a panel. Refuse to guess, and say so in the console.
  if (hits.length > 1) {
    console.warn(`[provenance] "${title}" matches ${hits.length} components on "${dashboardId}" (${hits.map((h) => h.key).join(', ')}) — names must be unique; not guessing.`)
    return null
  }
  return hits[0] || null
}

// Drop-in ⓘ for a Panel or Kpi that knows only its own title. Renders nothing
// when the surrounding dashboard has no provenance for that title, so it is
// safe to call unconditionally.
export function TitleTip({ title, role = null }) {
  const entry = useTitleProvenance(title, role)
  if (!entry) return null
  return <Tip entry={entry} />
}

// Lets a card suppress its own legacy hint glyph when the richer provenance tip
// is going to render — so the two never sit side by side, and a card with no
// provenance keeps the only tooltip it has.
export function useHasTitleProvenance(title, role = null) {
  return Boolean(useTitleProvenance(title, role))
}

// The inline trigger: an ⓘ beside a panel title that opens the provenance for
// that one component.
export function ProvenanceTip({ dashboardId, componentKey, align = 'right' }) {
  const entry = componentProv(dashboardId, componentKey)
  return <Tip entry={entry} align={align} />
}

const POP_W = 352      // 22rem, matched to the panel width below
const GAP = 8

// The popover is portalled to document.body and positioned fixed.
//
// It used to be an absolutely-positioned child of the panel, which meant any
// ancestor with overflow could clip it and any sibling with its own stacking
// context could paint over it — the sidebar did exactly that. A portal takes it
// out of both problems: nothing above it in the tree can clip or outrank it.
function Tip({ entry, align = 'right' }) {
  const results = useResults()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const btnRef = useRef(null)
  const popRef = useRef(null)

  // Anchor to the trigger, clamp inside the viewport, and flip above when there
  // is no room below.
  useEffect(() => {
    if (!open) return undefined
    const place = () => {
      const btn = btnRef.current
      if (!btn) return
      const r = btn.getBoundingClientRect()
      const h = popRef.current?.offsetHeight || 380
      let left = align === 'right' ? r.right - POP_W : r.left
      left = Math.max(GAP, Math.min(left, window.innerWidth - POP_W - GAP))
      let top = r.bottom + GAP
      if (top + h > window.innerHeight - GAP) top = Math.max(GAP, r.top - h - GAP)
      setPos({ left, top })
    }
    place()
    // `true` captures scrolls on any ancestor, not just the window.
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, align, entry])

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

  if (!entry) return null

  return (
    <>
      {/* Some tips sit inside a Link (the /beta roll-up tiles), so the click must
          not reach the anchor or opening the tip would navigate away. */}
      <button ref={btnRef} type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v) }}
        aria-expanded={open}
        aria-label={`Where "${entry.name}" comes from`}
        title={`${entry.name} — reads ${entry.reads?.map((r) => r.feed).join(', ') || 'no feed'}. Click for fields and joins.`}
        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${open ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-400 hover:bg-indigo-100 hover:text-indigo-700'}`}>
        i
      </button>

      {open && pos && createPortal(
        <div ref={popRef} role="dialog" aria-label={`Provenance for ${entry.name}`}
          style={{ position: 'fixed', left: pos.left, top: pos.top, width: POP_W, zIndex: 100 }}
          className="max-h-[80vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl ring-1 ring-slate-900/5">
          <div className="mb-2 flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <span className="text-xs font-semibold text-slate-800">{entry.name}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close"
              className="shrink-0 text-slate-300 hover:text-slate-600">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <Body entry={entry} results={results} />
        </div>,
        document.body,
      )}
    </>
  )
}

// The whole-dashboard methodology, rendered from the same model. Injected by
// BetaShell so every beta dashboard documents itself even where an inline ⓘ has
// not been wired to a particular panel.
export function ProvenanceSection({ dashboardId, results }) {
  const sectionResults = results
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
                <Body entry={c} results={sectionResults} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
