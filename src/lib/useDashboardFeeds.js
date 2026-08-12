import { useEffect, useMemo, useRef, useState } from 'react'
import { feedById, isLoadable } from './feeds'
import { loadAllFeeds } from './airia'
import { useConnection, isConnected } from './connection'
import { useDemoActive, demoResult } from './demoData'

// The loading pattern every dashboard shares: load the named feeds with rows,
// report results as they land, auto-run once a credential is present.
// `extra` is an optional async (signal) => value for anything beyond the feed
// catalog (a stats chain, a bare-array endpoint); its result lands in `extras`.
// `allowDemo` lets a page honour the fabricated demo records (the Insights
// only) — when the demo flag is on, feeds resolve from fixtures instead of the
// API and `demo` is returned true so the page can label every figure.
export function useDashboardFeeds(feedIds, { extra, allowDemo } = {}) {
  const conn = useConnection()
  const connected = isConnected(conn)
  const demo = useDemoActive() && Boolean(allowDemo)
  const [results, setResults] = useState({})
  const [extras, setExtras] = useState(null)
  const [running, setRunning] = useState(false)
  const [ranAt, setRanAt] = useState(null)
  const [complete, setComplete] = useState(false)
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const feeds = useMemo(() => feedIds.map(feedById).filter((f) => f && isLoadable(f)), [feedIds])

  async function run() {
    if (demo) {
      const seeded = {}
      for (const f of feeds) { const r = demoResult(f.id); if (r) seeded[f.id] = r }
      setResults(seeded); setExtras(null); setRanAt(new Date()); setComplete(true)
      return
    }
    // Stop. `complete` goes false here as well as `running`: the partial results
    // stay on screen deliberately, but they are not a finished reading and must
    // not be recorded as one.
    if (running) { abortRef.current?.abort(); setRunning(false); setComplete(false); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setResults({}); setExtras(null); setRunning(true); setComplete(false)
    try {
      const jobs = [
        loadAllFeeds(feeds, { signal: ctrl.signal, includeRows: true, onResult: (id, r) => setResults((p) => ({ ...p, [id]: r })) }),
      ]
      if (extra) jobs.push(extra(ctrl.signal).then(setExtras).catch(() => setExtras(null)))
      await Promise.all(jobs)
      // Only a run that was neither cancelled nor superseded may declare itself
      // finished. loadAllFeeds RESOLVES on abort rather than throwing, so without
      // this the aborted run walks straight past the await and sets complete back
      // to true over its own partial results — undoing the Stop above it and
      // recording a half-loaded reading.
      if (!ctrl.signal.aborted && abortRef.current === ctrl) {
        setRanAt(new Date()); setComplete(true)
      }
    } finally { setRunning(false) }
  }

  // Demo takes precedence while on; clearing it drops the fabricated records
  // immediately — back to live results if connected, an empty state if not.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (demo) run()
    else if (connected) run()
    else { setResults({}); setExtras(null); setRanAt(null); setComplete(false) }
  }, [connected, demo])

  const done = Object.values(results).filter((r) => r.status === 'ok' || r.status === 'error')
  // `complete` is state set by run() itself, not a value derived here. Anything
  // recording a reading needs "did a run FINISH", and every derivation of that
  // is wrong somewhere: `done.length === feeds.length` never holds in demo mode,
  // because only feeds with a fixture ever land in `results`; and `ranAt != null`
  // is still true from the previous run the moment Stop is pressed, so an
  // aborted run looked finished over half-loaded results.
  return { connected, demo, feeds, results, extras, running, ranAt, run, done, complete }
}

/* Shared readers over a feed result. */
// A feed has ANSWERED only if the request succeeded. `results[id]` alone is
// truthy for `{status:'error'}` as well, so guarding on it turns a failed request
// into a confident zero — the exact inversion every dashboard here is written to
// avoid. Guard on this instead.
export const answered = (r) => r?.status === 'ok'

export const rowsOf = (r) => (r?.status === 'ok' ? r.rows || [] : [])
export const popOf = (r) => (r?.status === 'ok' ? (r.total != null ? r.total : (r.rows || []).length) : null)
export const isSample = (r) => Boolean(r?.status === 'ok' && r.total != null && r.total > (r.rows || []).length)

export const daysSince = (iso) => {
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : Math.floor((Date.now() - t) / 86400000)
}
