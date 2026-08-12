// Posture history — the baseline the Progress & Trends screen needs.
//
// No Airia feed stores yesterday's numbers, so run-over-run movement has to be
// kept locally, the same way sanctions and remediation statuses already are.
// Every entry is a real reading of whatever was loaded at the time; nothing is
// interpolated or backdated.
//
// Two rules make the series trustworthy:
//
//   1. Demo readings are namespaced separately from live ones. Fabricated
//      sample data must never end up in a history a real decision is read off,
//      and flipping the toggle must not corrupt either series.
//   2. A reading is only recorded when the metrics it would store actually came
//      from somewhere. A snapshot full of nulls is not a data point, it is a
//      gap, and writing it would draw a line through nothing.
import { useEffect, useState } from 'react'

const KEY = 'discovery.posture.snapshots'
const LIMIT = 180
const EVENT = 'discovery:snapshots'

const emptyStore = () => ({ live: [], demo: [] })

function read() {
  try { return { ...emptyStore(), ...JSON.parse(localStorage.getItem(KEY) || '{}') } }
  catch { return emptyStore() }
}

function write(store) {
  try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(EVENT))
}

export const readSnapshots = (mode) => read()[mode === 'demo' ? 'demo' : 'live'] || []

export function clearSnapshots(mode) {
  const store = read()
  store[mode === 'demo' ? 'demo' : 'live'] = []
  write(store)
}

const dayOf = (iso) => String(iso).slice(0, 10)

// A reading is worth keeping only if at least the headline score resolved.
export const isRecordable = (metrics) => metrics?.score != null

// Append a reading.
//
// `force` is the manual "record now" path and always appends. The automatic path
// keeps at most one reading per day, but REPLACES an earlier automatic one rather
// than skipping — because feeds arrive incrementally, the first automatically
// recordable moment is usually a partial run, and skipping meant the day's stored
// reading was the partial one for good. Manual readings are never replaced.
export function recordSnapshot(mode, metrics, { force = false } = {}) {
  if (!isRecordable(metrics)) return false
  const bucket = mode === 'demo' ? 'demo' : 'live'
  const store = read()
  const list = store[bucket] || []
  const at = new Date().toISOString()
  const entry = { at, auto: !force, ...metrics }

  // Superseding DROPS the old reading and appends the new one, rather than
  // writing over its slot. Replacing in place kept the old array position while
  // giving it a new timestamp, so a manual reading recorded in between ended up
  // sitting after it — and every reader here is positional (latestOf, previousOf,
  // baselineOf, the chart), so the newest reading read as the older one and the
  // sign of every delta flipped.
  //
  // `s.auto === true`, not `!== false`: a reading written before this field
  // existed has no `auto` key and may have been a manual one. Dropping is
  // destructive, so only do it to a reading positively known to be automatic.
  const today = dayOf(at)
  const keep = force ? list : list.filter((s) => !(dayOf(s.at) === today && s.auto === true))

  // Sorted on write, so "array order is chronological" is guaranteed rather than
  // assumed — it also survives a clock adjustment and any seeded history.
  store[bucket] = [...keep, entry]
    .sort((a, b) => (String(a.at) < String(b.at) ? -1 : String(a.at) > String(b.at) ? 1 : 0))
    .slice(-LIMIT)
  write(store)
  return true
}

export function useSnapshots(mode) {
  const [snaps, setSnaps] = useState(() => readSnapshots(mode))
  useEffect(() => {
    const sync = () => setSnaps(readSnapshots(mode))
    sync()
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [mode])
  return snaps
}

// Record the current reading once per day, from whichever screen the user is
// on. Idempotent, so three screens sharing the same metrics do not each add a
// point. Demo readings go to the demo namespace.
// `complete` must be true before anything is recorded. Feeds arrive one at a
// time, so a score becomes computable partway through a run — recording then
// stores a reading built from half the estate, and every comparison afterwards is
// partial-against-partial.
export function useRecordSnapshot(mode, metrics, complete) {
  const sig = complete && isRecordable(metrics) ? JSON.stringify(metrics) : null
  useEffect(() => {
    if (sig) recordSnapshot(mode, JSON.parse(sig))
  }, [mode, sig])
}

/* -------------------------------- reading -------------------------------- */

// The comparison point: the most recent reading from an earlier day. Same-day
// readings are not a baseline — "since this morning" is not the movement the
// screen is claiming to show.
export function baselineOf(snaps) {
  if (snaps.length < 2) return null
  const latest = snaps[snaps.length - 1]
  const today = dayOf(latest.at)
  for (let i = snaps.length - 2; i >= 0; i -= 1) {
    if (dayOf(snaps[i].at) !== today) return snaps[i]
  }
  return null
}

// Any earlier reading, used when there is no previous *day* yet but the user
// has manually recorded more than one point. Labelled differently by the UI so
// an intra-day comparison never reads as day-over-day.
export const previousOf = (snaps) => (snaps.length >= 2 ? snaps[snaps.length - 2] : null)

export const latestOf = (snaps) => (snaps.length ? snaps[snaps.length - 1] : null)

// Movement on one metric. `better` says which direction is good, so the UI can
// colour a fall in exposures green and a fall in coverage red.
export function deltaOf(latest, baseline, key, better = 'down') {
  if (!latest || !baseline) return null
  const a = latest[key]
  const b = baseline[key]
  if (a == null || b == null) return null
  const change = a - b
  return {
    change,
    improved: change === 0 ? null : better === 'down' ? change < 0 : change > 0,
  }
}

// Points for the score line, in order, as TrendChart wants them.
export const scorePoints = (snaps) =>
  snaps.filter((s) => s.score != null).map((s) => ({ date: new Date(s.at), value: s.score }))

const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// Record today's reading and hand back what the screens need to describe
// movement. A previous *day* is preferred; failing that, an earlier reading the
// user recorded manually is used but labelled as such, so an intra-day
// comparison is never presented as day-over-day.
export function usePostureHistory(mode, metrics, complete = false) {
  useRecordSnapshot(mode, metrics, complete)
  const snaps = useSnapshots(mode)
  const dayBaseline = baselineOf(snaps)
  const baseline = dayBaseline || previousOf(snaps)
  return {
    snaps,
    latest: latestOf(snaps),
    baseline,
    dayOverDay: Boolean(dayBaseline),
    sinceLabel: dayBaseline ? `vs. ${shortDate(dayBaseline.at)}` : baseline ? 'vs. previous reading' : null,
    recorded: snaps.length > 0,
  }
}
