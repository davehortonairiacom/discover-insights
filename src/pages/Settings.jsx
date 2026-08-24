import { useEffect, useState } from 'react'
import { FEEDS } from '../lib/feeds'
import { readDenominators, writeDenominators } from '../lib/dashboards'
import { testToken, testApiKey } from '../lib/airia'
import {
  API_BASE_DEFAULT, AUTH_LABEL, useConnection, writeConnection, clearConnection,
  isConnected, maskToken, normalizeToken, tokenStatus,
} from '../lib/connection'

function secondsLabel(s) {
  if (s == null) return null
  if (s <= 0) return 'expired'
  return s < 60 ? `${s}s left` : `${Math.floor(s / 60)}m ${s % 60}s left`
}

export default function Settings() {
  const [denom, setDenom] = useState(readDenominators)
  const [denomSaved, setDenomSaved] = useState(false)
  const conn = useConnection()
  const connected = isConnected(conn)

  const [baseUrl, setBaseUrl] = useState(conn.baseUrl || API_BASE_DEFAULT)
  const [raw, setRaw] = useState(conn.token)
  const [rawKey, setRawKey] = useState(conn.apiKey)
  const [preferred, setPreferred] = useState(conn.preferred || 'bearer')
  const [reveal, setReveal] = useState(false)
  const [testing, setTesting] = useState(null) // null | 'bearer' | 'apikey'
  const [msg, setMsg] = useState(null) // { tone, text }
  const [, tick] = useState(0)

  // Airia access tokens last ~5 minutes; keep the countdown honest.
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])

  const token = normalizeToken(raw)
  const apiKey = normalizeToken(rawKey)
  const tok = tokenStatus(raw)
  const bearerLooksLikeKey = /^ak-/.test(token)
  const keyLooksLikeJwt = /^eyJ/.test(apiKey)
  const dirty = baseUrl !== conn.baseUrl || token !== conn.token || apiKey !== conn.apiKey || preferred !== conn.preferred

  function save() {
    if (!token && !apiKey) { setMsg({ tone: 'bad', text: 'Add at least one credential — a bearer token, an API key, or both.' }); return }
    if (bearerLooksLikeKey) { setMsg({ tone: 'bad', text: 'The bearer field holds an ak- API key. Put it in the API key field instead.' }); return }
    if (keyLooksLikeJwt) { setMsg({ tone: 'bad', text: 'The API key field holds a JWT. Put it in the bearer field instead.' }); return }
    writeConnection({ baseUrl, token, apiKey, preferred })
    setRaw(token); setRawKey(apiKey)
    setMsg({ tone: 'ok', text: 'Saved. Feeds are unlocked.' })
  }

  function disconnect() {
    clearConnection(); setRaw(''); setRawKey(''); setBaseUrl(API_BASE_DEFAULT)
    setMsg({ tone: 'ok', text: 'Credentials removed.' })
  }

  async function pasteInto(setter) {
    try { setter(normalizeToken(await navigator.clipboard.readText())); setMsg(null) }
    catch { setMsg({ tone: 'bad', text: 'Clipboard blocked by the browser — paste into the field instead.' }) }
  }

  // Pinned to ONE credential, so each is tested on its own merit rather than
  // silently rescued by failover. Bearer hits /v1/Profile (it needs the caller's
  // identity anyway); an API key carries no identity and would 401 there by
  // design, so it hits a tenant-scoped feed instead — that way a valid key
  // reads as valid rather than looking broken.
  async function testConnection(kind) {
    const value = kind === 'bearer' ? token : apiKey
    if (!value) { setMsg({ tone: 'bad', text: `Add ${kind === 'bearer' ? 'a bearer token' : 'an API key'} first.` }); return }
    if (dirty) { writeConnection({ baseUrl, token, apiKey, preferred }); setRaw(token); setRawKey(apiKey) }
    setTesting(kind); setMsg(null)
    try {
      if (kind === 'bearer') {
        const p = await testToken({ authOnly: kind })
        const who = p?.email || [p?.givenName, p?.surname].filter(Boolean).join(' ') || 'the current user'
        setMsg({ tone: 'ok', text: `${AUTH_LABEL[kind]} works — /v1/Profile returned ${who}.` })
      } else {
        const p = await testApiKey({ authOnly: kind })
        const total = p?.totalCount ?? p?.items?.length
        setMsg({ tone: 'ok', text: `${AUTH_LABEL[kind]} works — /v1/Users reached the tenant${total != null ? ` (${total} users)` : ''}. It still won't carry a signed-in identity, so /v1/Profile and other user-context endpoints will 401 with this credential alone.` })
      }
    } catch (e) {
      setMsg({ tone: 'bad', text: `${AUTH_LABEL[kind]}: ${e.message}` })
    } finally { setTesting(null) }
  }

  const live = FEEDS.filter((f) => f.verified === 'live').length
  const documented = FEEDS.filter((f) => f.verified === 'documented').length

  return (
    <div className="max-w-3xl">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="mt-0.5 text-sm text-slate-500">Connect Airia and choose what Discovery loads.</p>
      </div>

      {/* ---- Airia connection ---- */}
      <div className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Airia connection</h2>
            <p className="mt-0.5 text-xs text-slate-500">Hold either credential, or both — requests fail over between them.</p>
          </div>
          {connected && !tok?.expired
            ? <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                Connected
              </span>
            : connected && tok?.expired
              ? <span className="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Token expired</span>
              : <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Not connected</span>}
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs text-slate-500">Airia API base URL</label>
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder={API_BASE_DEFAULT}
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
          <p className="mt-1 text-xs text-slate-400">
            The API host, not the UI host — Airia serves its UI from <code className="font-mono">demo.airia.ai</code> but its API from <code className="font-mono">demo.api.airia.ai</code>.
          </p>

          {/* ---- Bearer JWT ---- */}
          <div className="mt-4 flex items-center justify-between">
            <label className="mb-1 block text-xs font-medium text-slate-600">Bearer token (JWT)</label>
            <div className="flex items-center gap-3 text-xs">
              <button onClick={() => pasteInto(setRaw)} className="text-indigo-600 hover:underline">Paste</button>
              <button onClick={() => setReveal((v) => !v)} className="text-slate-500 hover:text-slate-700">{reveal ? 'Hide' : 'Show'}</button>
              <button onClick={() => testConnection('bearer')} disabled={testing === 'bearer'}
                className="text-slate-500 hover:text-slate-700 disabled:opacity-40">{testing === 'bearer' ? 'Testing…' : 'Test'}</button>
            </div>
          </div>
          <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={reveal ? 4 : 2}
            placeholder="Bearer eyJhbGciOiJSUzI1NiIs…  (the “Bearer ” prefix is optional)"
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            style={reveal ? undefined : { WebkitTextSecurity: 'disc' }} />
          {token && (
            bearerLooksLikeKey ? (
              <div className="mt-1 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">That is an <code className="font-mono">ak-</code> API key — put it in the field below.</div>
            ) : tok?.readable ? (
              <div className={`mt-1 rounded-md px-3 py-2 text-xs ${tok.expired ? 'bg-red-50 text-red-800' : 'bg-slate-50 text-slate-600'}`}>
                <span className="font-medium">{tok.name || tok.email || 'Unknown user'}</span>
                {tok.org && <span className="text-slate-400"> · {tok.org}</span>}
                <span className="ml-1">· {tok.expired ? 'expired' : secondsLabel(tok.secondsLeft)}{tok.lifetime ? ` (${Math.round(tok.lifetime / 60)}-min token)` : ''}</span>
              </div>
            ) : (
              <div className="mt-1 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">Not a readable JWT — double-check what was copied.</div>
            )
          )}

          {/* ---- API key ---- */}
          <div className="mt-4 flex items-center justify-between">
            <label className="mb-1 block text-xs font-medium text-slate-600">API key (optional)</label>
            <div className="flex items-center gap-3 text-xs">
              <button onClick={() => pasteInto(setRawKey)} className="text-indigo-600 hover:underline">Paste</button>
              <button onClick={() => testConnection('apikey')} disabled={testing === 'apikey'}
                className="text-slate-500 hover:text-slate-700 disabled:opacity-40">{testing === 'apikey' ? 'Testing…' : 'Test'}</button>
            </div>
          </div>
          <input value={rawKey} onChange={(e) => setRawKey(e.target.value)} placeholder="ak-…"
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            style={reveal ? undefined : { WebkitTextSecurity: 'disc' }} />
          {apiKey && keyLooksLikeJwt && (
            <div className="mt-1 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">That is a JWT — put it in the bearer field above.</div>
          )}
          <p className="mt-1 text-xs text-slate-400">
            Sent as <code className="font-mono">X-API-Key</code>. Long-lived, so it survives the bearer token’s
            5-minute expiry — but it carries no user identity, and user-context endpoints may reject it.
          </p>

          {/* ---- Preference + failover ---- */}
          {token && apiKey && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-medium">Try first</span>
              <select value={preferred} onChange={(e) => setPreferred(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs">
                <option value="bearer">Bearer token</option>
                <option value="apikey">API key</option>
              </select>
              <span className="text-slate-400">If it returns 401/403, the other is tried automatically and the feed says which one worked.</span>
            </div>
          )}

          {connected && !dirty && (
            <p className="mt-2 font-mono text-[11px] text-slate-400">
              {conn.token && <>bearer {maskToken(conn.token)}</>}{conn.token && conn.apiKey && ' · '}{conn.apiKey && <>key {maskToken(conn.apiKey)}</>}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button onClick={save} disabled={!dirty}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40">Save credentials</button>
            {connected && <button onClick={disconnect} className="ml-auto rounded-md border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50">Disconnect</button>}
          </div>

          {msg && (
            <div className={`mt-3 rounded-md px-3 py-2 text-sm ${msg.tone === 'ok' ? 'bg-emerald-50 text-emerald-700' : msg.tone === 'bad' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
              {msg.text}
            </div>
          )}

          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-400">
            <p>
              <span className="font-medium text-slate-500">Tokens are short-lived.</span> Airia issues ~5-minute access
              tokens from Keycloak, so a paste is good for about five minutes. A durable setup needs the refresh-token
              grant against <code className="font-mono">{'{tenant}'}.identity.airia.ai</code> — see
              <code className="font-mono"> docs/api/jwt-auth.md</code> in se-skills.
            </p>
            <p>
              <span className="font-medium text-slate-500">How requests are sent.</span> Airia only accepts its own
              origin, so calls route through the Vite dev proxy at <code className="font-mono">/airia</code>.
            </p>
            <p>
              <span className="font-medium text-slate-500">Security.</span> The token sits in this browser’s
              localStorage, readable by any script on the page. Local development only — hold it server-side before deploying.
            </p>
          </div>
        </div>
      </div>

      {/* ---- Feed catalog ---- */}
      <div className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Feed catalog</h2>
        <p className="mt-0.5 text-xs text-slate-500">{FEEDS.length} feeds mapped across Airia’s Studio, Security, Monitoring, and Discover surfaces.</p>
        <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
          <li><span className="mr-2 inline-block rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">{live} verified live</span> called successfully against the demo tenant.</li>
          <li><span className="mr-2 inline-block rounded bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700">{documented} documented</span> paths from se-skills; columns derive from the first response.</li>
          <li><span className="mr-2 inline-block rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">{FEEDS.length - live - documented} need capture</span> no endpoint known — HAR those pages in Airia.</li>
        </ul>
      </div>

      {/* ---- Estate size ----
           Coverage is observed ÷ estate, and no Airia endpoint reports fleet size
           or licence count. This used to live on the Coverage Confidence
           dashboard; it belongs in settings because it is configuration, and
           because three dashboards now read it. */}
      <div className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Estate size</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Coverage is what we observed divided by what exists. No Airia endpoint reports either of these, so
          without them the coverage figures read as an em-dash rather than an invented percentage.
        </p>
        <form className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const next = { devices: Number(f.get('devices')) || null, users: Number(f.get('users')) || null }
            writeDenominators(next)
            setDenom(next)
            setDenomSaved(true)
          }}>
          <label className="text-xs text-slate-600">
            <span className="mb-1 block">Devices in fleet</span>
            <input name="devices" type="number" min="1" defaultValue={denom.devices ?? ''} placeholder="e.g. 3860"
              className="w-36 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs text-slate-600">
            <span className="mb-1 block">Licensed users</span>
            <input name="users" type="number" min="1" defaultValue={denom.users ?? ''} placeholder="e.g. 4200"
              className="w-36 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          </label>
          <button type="submit" className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500">
            Save estate size
          </button>
          {denomSaved && <span className="text-xs font-medium text-emerald-700">Saved</span>}
        </form>
        <p className="mt-2 text-[11px] text-slate-400">
          Stored in this browser only. Demo data carries its own estate size, so these values apply to live tenants.
        </p>
      </div>

      {/* ---- Workspace ---- */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Workspace</h2>
        <label className="mb-1 mt-3 block text-xs text-slate-500">Name</label>
        <input defaultValue="Discovery" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <button className="mt-2 rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50">Save details</button>
      </div>
    </div>
  )
}
