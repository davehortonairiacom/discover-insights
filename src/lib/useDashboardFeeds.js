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
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const feeds = useMemo(() => feedIds.map(feedById).filter((f) => f && isLoadable(f)), [feedIds])

  async function run() {
    if (demo) {
      const seeded = {}
      for (const f of feeds) { const r = demoResult(f.id); if (r) seeded[f.id] = r }
      setResults(seeded); setExtras(null); setRanAt(new Date())
      return
    }
    if (running) { abortRef.current?.abort(); setRunning(false); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setResults({}); setExtras(null); setRunning(true)
    try {
      const jobs = [
        loadAllFeeds(feeds, { signal: ctrl.signal, includeRows: true, onResult: (id, r) => setResults((p) => ({ ...p, [id]: r })) }),
      ]
      if (extra) jobs.push(extra(ctrl.signal).then(setExtras).catch(() => setExtras(null)))
      await Promise.all(jobs)
      setRanAt(new Date())
    } finally { setRunning(false) }
  }

  // Demo takes precedence while on; clearing it drops the fabricated records
  // immediately — back to live results if connected, an empty state if not.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (demo) run()
    else if (connected) run()
    else { setResults({}); setExtras(null); setRanAt(null) }
  }, [connected, demo])

  const done = Object.values(results).filter((r) => r.status === 'ok' || r.status === 'error')
  // Has a run FINISHED? Anything recording a reading needs this, and counting
  // `done` against `feeds` is the wrong test: in demo mode only feeds with a
  // fixture ever land in `results`, so that count never reaches `feeds.length`.
  // `ranAt` is the honest signal — set after Promise.all in the live path and
  // straight away in the demo path, and left unset when a run throws.
  const complete = !running && ranAt != null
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
