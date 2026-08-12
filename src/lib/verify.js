// Check the provenance model against what the API actually returned.
//
// Two things in this app are hand-declared rather than observed: the `verified`
// flag on each feed, and the live/partial/gap status on each rebuilt widget.
// Both are claims, and a claim goes stale silently.
//
// What CAN be measured is narrower but far more useful than it sounds: for every
// field the provenance model says a panel reads, did that field actually appear
// on the rows this run loaded? That turns "we believe browser-events carries a
// timestamp" into "timestamp was present on 900 of 900 rows we just read".
//
// What CANNOT be measured, and must not be faked:
//   - the list of the competitor's widgets. No endpoint knows what Reco's screens
//     show, so the mapping from their widget to an Airia field is a human
//     judgement and stays one.
//   - therefore `gap` itself. "No feed carries a sanction state" is a conclusion
//     about the whole catalog, not a failed field lookup.
// So this module verifies the FIELDS a panel claims to read. Where the measured
// result disagrees with the declaration, the UI says so rather than picking a
// winner.

// Field entries in the model are not all real field names. Some are pseudo
// entries describing how the row is used, and some list alternative keys the
// code tries in order.
const PSEUDO = /^\(.*\)$/            // (whole row), (server total), (row count), …
const isPseudo = (f) => PSEUDO.test(String(f).trim())
const alternatives = (f) => String(f).split('|').map((x) => x.trim()).filter(Boolean)

// Is a key present on a row? Treats null as present-but-empty, because a field
// that exists and is null is a different fact from a field that is absent.
const hasKey = (row, key) => row != null && typeof row === 'object' && Object.hasOwn(row, key)

/**
 * Verify one declared field against the rows actually loaded.
 * Returns null for pseudo entries — there is nothing to check.
 */
export function verifyField(field, rows) {
  if (isPseudo(field)) return null
  const keys = alternatives(field)
  if (!rows.length) return { field, state: 'unknown', why: 'no rows to check against' }

  let best = null
  for (const key of keys) {
    const present = rows.reduce((n, r) => n + (hasKey(r, key) ? 1 : 0), 0)
    const nonEmpty = rows.reduce((n, r) => n + (hasKey(r, key) && r[key] != null && r[key] !== '' ? 1 : 0), 0)
    if (!best || present > best.present) best = { key, present, nonEmpty }
  }

  if (!best || best.present === 0) {
    return { field, state: 'absent', why: `not present on any of ${rows.length} loaded rows`, matched: null }
  }
  if (best.present < rows.length) {
    return { field, state: 'partial', why: `on ${best.present} of ${rows.length} rows`, matched: best.key }
  }
  if (best.nonEmpty === 0) {
    return { field, state: 'empty', why: `present on all ${rows.length} rows but always null or empty`, matched: best.key }
  }
  return { field, state: 'present', why: `on all ${rows.length} rows${best.nonEmpty < best.present ? `, ${best.nonEmpty} populated` : ''}`, matched: best.key }
}

/** Verify one `reads` entry — the feed answered, and its declared fields. */
export function verifyRead(read, results) {
  const res = results?.[read.feed]
  if (!res) return { feed: read.feed, feedState: 'not-loaded', rows: 0, fields: [] }
  if (res.status !== 'ok') {
    return { feed: read.feed, feedState: 'error', error: res.error || 'request failed', rows: 0, fields: [] }
  }
  const rows = res.rows || []
  return {
    feed: read.feed,
    feedState: rows.length ? 'ok' : 'empty',
    rows: rows.length,
    total: res.total ?? null,
    demo: Boolean(res.demo),
    fields: (read.fields || []).map((f) => verifyField(f, rows)).filter(Boolean),
  }
}

/**
 * Verify a whole component. `status` is the measured verdict about the FIELDS it
 * reads — never about whether the competitor's widget is reproducible, which is
 * not observable.
 */
export function verifyComponent(component, results) {
  const reads = (component.reads || []).map((r) => verifyRead(r, results))
  if (!reads.length) {
    return { status: component.sources?.length ? 'in-repo' : 'no-reads', reads }
  }
  const anyLoaded = reads.some((r) => r.feedState === 'ok' || r.feedState === 'empty')
  if (!anyLoaded) return { status: 'unavailable', reads }

  const checked = reads.flatMap((r) => r.fields)
  const bad = checked.filter((f) => f.state === 'absent')
  const soft = checked.filter((f) => f.state === 'partial' || f.state === 'empty')
  const errored = reads.filter((r) => r.feedState === 'error' || r.feedState === 'not-loaded')

  if (bad.length) return { status: 'fields-missing', reads, missing: bad.length, checked: checked.length }
  if (errored.length || soft.length) return { status: 'partial', reads, soft: soft.length, checked: checked.length }
  return { status: 'verified', reads, checked: checked.length }
}

/** Roll the above up over a dashboard. */
export function verifyDashboard(doc, results) {
  if (!doc) return null
  const per = doc.components.map((c) => ({ key: c.key, name: c.name, ...verifyComponent(c, results) }))
  const tally = per.reduce((m, c) => { m[c.status] = (m[c.status] || 0) + 1; return m }, {})
  const measurable = per.filter((c) => ['verified', 'partial', 'fields-missing'].includes(c.status))
  return {
    components: per,
    tally,
    measurable: measurable.length,
    verified: tally.verified || 0,
    // Only meaningful where something was measurable at all.
    pct: measurable.length ? Math.round(((tally.verified || 0) / measurable.length) * 100) : null,
  }
}

/**
 * Does the catalog's hand-declared `verified` flag on a feed match what the run
 * observed? This is the drift check that a declaration cannot do for itself.
 */
export function verifyFeedClaim(feed, results) {
  const res = results?.[feed.id]
  const declared = feed.verified === 'live' ? 'live' : feed.verified === 'documented' ? 'documented' : 'none'
  if (!res) return { declared, observed: 'not-loaded', agrees: null }
  const observed = res.status !== 'ok' ? 'failed' : (res.rows || []).length ? 'answered' : 'answered-empty'
  // A feed declared live that failed, or declared documented that answered, is
  // worth surfacing — the catalog is out of date in one direction or the other.
  const agrees = declared === 'live'
    ? observed === 'answered' || observed === 'answered-empty'
    : observed === 'failed' || observed === 'not-loaded'
  return { declared, observed, agrees, demo: Boolean(res.demo) }
}

export const FIELD_STATE = {
  present: { label: '✓', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', title: 'present on every loaded row' },
  partial: { label: '~', cls: 'bg-amber-50 text-amber-700 ring-amber-200', title: 'present on some rows only' },
  empty: { label: '∅', cls: 'bg-amber-50 text-amber-700 ring-amber-200', title: 'present but always null or empty' },
  absent: { label: '✗', cls: 'bg-red-50 text-red-700 ring-red-200', title: 'not present on any loaded row' },
  unknown: { label: '?', cls: 'bg-slate-100 text-slate-500 ring-slate-200', title: 'nothing loaded to check against' },
}
