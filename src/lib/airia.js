// Airia API client.
//
// Requests go to /airia/* so the Vite dev proxy can forward them to the real
// API host (see vite.config.js) — a direct browser call is blocked by CORS.
import { readConnection, credentials, API_BASE_DEFAULT, AUTH_LABEL } from './connection'

export { API_BASE_DEFAULT }

// Pull the row array out of a response, e.g. 'assets.items' or '' for a root array.
// Airia changes the wrapper key with the query params (/v1/ShadowAiEvents returns
// `events` when sorted by timestamp but `apps` from its analytics route), so fall
// back to the first array of objects rather than rendering an empty table.
export function pick(json, path) {
  if (path) {
    const v = path.split('.').reduce((o, k) => (o == null ? o : o[k]), json)
    if (Array.isArray(v)) return v
  }
  if (Array.isArray(json)) return json
  for (const v of Object.values(json || {})) {
    if (Array.isArray(v) && (v.length === 0 || typeof v[0] === 'object')) return v
  }
  return []
}

// Fired when a request had to fall back to the other credential, so the UI can
// say so rather than silently papering over a dead token.
export const AUTH_EVENT = 'airia:auth-failover'

// Tries each saved credential in preference order, failing over ONLY on 401/403
// (a 404 means the path is wrong, and retrying with another credential would
// just muddy the diagnosis). `authOnly` pins a single credential — that's how
// the two can be compared head to head.
export async function airiaFetch(path, { query, signal, report, authOnly, host } = {}) {
  const conn = readConnection()
  const all = credentials(conn)
  const creds = authOnly ? all.filter((c) => c.kind === authOnly) : all
  // Some feeds live on a sibling service host (the MCP gateway). `host` is a
  // function of the configured base URL so it stays tenant-agnostic.
  const base = conn.baseUrl || API_BASE_DEFAULT
  const target = typeof host === 'function' ? host(base) : host || base

  if (creds.length === 0) {
    throw new Error(authOnly
      ? `No ${AUTH_LABEL[authOnly].toLowerCase()} saved. Add one in Settings.`
      : 'No credential saved. Add a bearer token or API key in Settings.')
  }

  const qs = new URLSearchParams(query || {}).toString()
  const url = `/airia${path}${qs ? `?${qs}` : ''}`
  let authErr = null

  for (let i = 0; i < creds.length; i++) {
    const c = creds[i]
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json, text/plain, */*',
        [c.header]: c.format(c.value),
        'x-airia-target': target,
        'x-correlation-id': crypto.randomUUID(),
      },
      signal,
    })

    if (res.status === 401 || res.status === 403) {
      authErr = new Error(`${res.status} with ${AUTH_LABEL[c.kind].toLowerCase()}`)
      continue // try the other credential
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText || ''}`.trim())

    if (report) { report.auth = c.kind; report.failedOver = i > 0 }
    if (i > 0) {
      window.dispatchEvent(new CustomEvent(AUTH_EVENT, {
        detail: { used: c.kind, failed: creds[0].kind, path },
      }))
    }
    return res.json()
  }

  throw new Error(creds.length > 1
    ? `Rejected by both credentials (${authErr?.message}). Both may be expired or lack access.`
    : `${authErr?.message} — check the credential in Settings.`)
}

// Load one feed's rows using its catalog entry. Feeds whose path is scoped to a
// user (/v2/Users/{userId}/...) resolve that id from the profile first.
// Returns { rows, auth, failedOver } — `auth` says which credential actually served it.
export async function loadFeed(feed, { signal, authOnly } = {}) {
  let path = feed.path
  if (feed.needsUserId) {
    const profile = await airiaFetch('/v1/Profile', { signal, authOnly })
    const uid = profile?.id || profile?.userId || profile?.user?.id
    if (!uid) throw new Error('Could not resolve the signed-in user id from /v1/Profile.')
    path = path.replace('{userId}', uid)
  }
  const report = {}
  // A feed whose query depends on "now" (the metrics rollups want an explicit
  // date window) declares it as a function rather than a frozen object.
  const query = typeof feed.query === 'function' ? feed.query() : feed.query
  const json = await airiaFetch(path, { query, signal, report, authOnly, host: feed.host })
  // A singleton endpoint returns one config object, not a list — show it as a single
  // row rather than an empty table.
  const rows = feed.singleton && json && typeof json === 'object' && !Array.isArray(json)
    ? [json]
    : pick(json, feed.recordsPath)
  return { rows, total: totalOf(json, feed.recordsPath), auth: report.auth, failedOver: report.failedOver }
}

// Discovery fetches ONE page per feed — it does not walk pagination. Where the
// response says how many rows exist server-side, surface it, so 50 rows out of
// 110,904 never reads as "there are 50".
function totalOf(json, recordsPath) {
  if (!json || typeof json !== 'object') return null
  // A nested rows path means the count sits beside the array, not at the root:
  // /v1/AiAssets puts rows at assets.items and the total at assets.totalCount.
  const parent = recordsPath?.includes('.')
    ? recordsPath.split('.').slice(0, -1).reduce((o, k) => (o == null ? o : o[k]), json)
    : null
  const n = parent?.totalCount ?? parent?.totalItems
    ?? json.totalCount ?? json.total ?? json.totalItems
    ?? json.pagination?.totalItems ?? json.pagination?.totalCount  // ShadowAiEvents
    ?? json.data?.totalCount ?? json.data?.total                   // metrics rollups
  return typeof n === 'number' ? n : null
}

// Drill into one row. A `drill` with a recordsPath returns a child LIST
// (a repo's scan runs); without one it returns a single RECORD (an audit entry).
export async function loadDrill(feed, row, { signal } = {}) {
  const d = feed.drill
  const id = row?.[d.rowKey]
  if (id == null || id === '') throw new Error(`This row has no "${d.rowKey}" to drill into.`)
  const json = await airiaFetch(d.path.replace('{id}', encodeURIComponent(id)), { query: d.query, signal, host: feed.host })
  return d.recordsPath === undefined
    ? { kind: 'record', data: json }
    : { kind: 'list', data: pick(json, d.recordsPath) }
}

// Run every loadable feed, a few at a time so the API isn't hammered.
// Reports each result as it lands rather than at the end.
// `includeRows` hands back the rows themselves, not just a count. The catalog
// page only needs counts and holding ~50 feeds of rows would be wasteful; a
// dashboard computing over field values needs the rows, so it opts in.
export async function loadAllFeeds(feeds, { concurrency = 4, onResult, signal, authOnly, includeRows = false } = {}) {
  const queue = [...feeds]
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) return
      const feed = queue.shift()
      onResult?.(feed.id, { status: 'loading' })
      try {
        const { rows, total, auth, failedOver } = await loadFeed(feed, { signal, authOnly })
        onResult?.(feed.id, { status: 'ok', count: rows.length, total, auth, failedOver, ...(includeRows ? { rows } : {}) })
      } catch (e) {
        if (e.name === 'AbortError') return
        onResult?.(feed.id, { status: 'error', error: e.message })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker))
}

// Cheap authenticated call used to verify a credential. /v1/Profile returns the
// signed-in user, so it needs a bearer — an API key carries no identity and
// 401s there by design, which makes it the wrong probe for that credential.
// Key checks hit a tenant-scoped feed instead, so a valid key reads as valid.
export const testToken = (opts) => airiaFetch('/v1/Profile', opts)
export const testApiKey = (opts) => airiaFetch('/v1/Users', { ...opts, query: { pageNumber: 1, pageSize: 1 } })
