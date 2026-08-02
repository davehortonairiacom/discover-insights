import { useEffect, useState } from 'react'

// Airia connection settings.
//
// SECURITY: the bearer token lives in localStorage, which any script on the
// page can read. That is acceptable for a local-only baseline but is NOT
// production-safe — before this ships, move the token server-side and proxy
// Airia calls so it never reaches the browser.
const KEY = 'discovery.airia.connection'
const EVENT = 'airia:connection'

// Airia serves its UI and its API from different hosts.
export const API_BASE_DEFAULT = 'https://demo.api.airia.ai'

// Two credentials can be held at once. They are not equivalent: the bearer JWT
// carries the calling user's identity (needed by user-context endpoints), while
// an ak- API key is a long-lived service credential. Which one reaches more is
// an open question, so both can be stored and requests fail over between them.
const EMPTY = { baseUrl: API_BASE_DEFAULT, token: '', apiKey: '', preferred: 'bearer', savedAt: null }

export function readConnection() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { ...EMPTY, ...saved, baseUrl: saved.baseUrl || API_BASE_DEFAULT }
  } catch { return { ...EMPTY } }
}

export function writeConnection(next) {
  const prev = readConnection()
  localStorage.setItem(KEY, JSON.stringify({
    baseUrl: (next.baseUrl ?? prev.baseUrl ?? API_BASE_DEFAULT).trim().replace(/\/+$/, ''),
    token: normalizeToken(next.token ?? prev.token),
    apiKey: normalizeToken(next.apiKey ?? prev.apiKey),
    preferred: next.preferred ?? prev.preferred ?? 'bearer',
    savedAt: new Date().toISOString(),
  }))
  window.dispatchEvent(new Event(EVENT))
}

export const AUTH_LABEL = { bearer: 'Bearer token', apikey: 'API key' }

// Credentials to try, preferred first.
export function credentials(c) {
  const list = []
  const bearer = { kind: 'bearer', value: c?.token, header: 'Authorization', format: (v) => `Bearer ${v}` }
  const key = { kind: 'apikey', value: c?.apiKey, header: 'X-API-Key', format: (v) => v }
  const order = c?.preferred === 'apikey' ? [key, bearer] : [bearer, key]
  for (const x of order) if (x.value) list.push(x)
  return list
}

export function clearConnection() {
  localStorage.removeItem(KEY)
  window.dispatchEvent(new Event(EVENT))
}

// Either credential is enough — the base URL always has a default.
export const isConnected = (c) => Boolean(c?.token || c?.apiKey)

// Accept the token however it was copied: bare, "Bearer x", "Authorization: Bearer x",
// quoted, or wrapped across lines by the clipboard.
export function normalizeToken(raw) {
  return String(raw || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')      // unwrap quotes BEFORE the prefixes,
    .replace(/^authorization\s*:\s*/i, '') // else `"Bearer eyJ…"` keeps its prefix
    .replace(/^bearer\s+/i, '')
    .replace(/^["'`]+|["'`]+$/g, '')      // and again, for `Authorization: "Bearer …"`
    .replace(/\s+/g, '')                   // a JWT never contains whitespace
}

export function decodeJwt(token) {
  try {
    const part = String(token).split('.')[1]
    if (!part) return null
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))))
  } catch { return null }
}

// Who a token is for and how long it has left. Airia's access tokens are
// short-lived (5 minutes on the demo tenant), so the UI surfaces this.
export function tokenStatus(token) {
  const t = normalizeToken(token)
  if (!t) return null
  const c = decodeJwt(t)
  if (!c) return { readable: false }
  const now = Date.now() / 1000
  return {
    readable: true,
    name: c.name,
    email: c.email || c.preferred_username,
    org: c.active_organization?.name,
    issuer: c.iss,
    expired: c.exp ? now >= c.exp : false,
    secondsLeft: c.exp ? Math.round(c.exp - now) : null,
    lifetime: c.exp && c.iat ? c.exp - c.iat : null,
  }
}

export function maskToken(t) {
  if (!t) return ''
  return t.length <= 12 ? '•'.repeat(t.length) : `${t.slice(0, 6)}${'•'.repeat(12)}${t.slice(-4)}`
}

// Shared across pages, so saving in Settings updates Feeds immediately.
export function useConnection() {
  const [conn, setConn] = useState(readConnection)
  useEffect(() => {
    const sync = () => setConn(readConnection())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync) // other tabs
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  return conn
}
