import { useEffect, useMemo, useRef, useState } from 'react'
import { feedById, isLoadable } from './feeds'
import { loadAllFeeds } from './airia'
import { useConnection, isConnected } from './connection'

// The loading pattern every dashboard shares: load the named feeds with rows,
// report results as they land, auto-run once a credential is present.
// `extra` is an optional async (signal) => value for anything beyond the feed
// catalog (a stats chain, a bare-array endpoint); its result lands in `extras`.
export function useDashboardFeeds(feedIds, { extra } = {}) {
  const conn = useConnection()
  const connected = isConnected(conn)
  const [results, setResults] = useState({})
  const [extras, setExtras] = useState(null)
  const [running, setRunning] = useState(false)
  const [ranAt, setRanAt] = useState(null)
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const feeds = useMemo(() => feedIds.map(feedById).filter((f) => f && isLoadable(f)), [feedIds])

  async function run() {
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

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (connected) run() }, [connected])

  const done = Object.values(results).filter((r) => r.status === 'ok' || r.status === 'error')
  return { connected, feeds, results, extras, running, ranAt, run, done }
}

/* Shared readers over a feed result. */
export const rowsOf = (r) => (r?.status === 'ok' ? r.rows || [] : [])
export const popOf = (r) => (r?.status === 'ok' ? (r.total != null ? r.total : (r.rows || []).length) : null)
export const isSample = (r) => Boolean(r?.status === 'ok' && r.total != null && r.total > (r.rows || []).length)

export const daysSince = (iso) => {
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : Math.floor((Date.now() - t) / 86400000)
}
