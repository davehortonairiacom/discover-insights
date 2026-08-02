import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Airia's API lives on a different host from its UI (demo.airia.ai ->
// demo.api.airia.ai) and only allows its own origin, so a browser call straight
// from localhost is blocked by CORS. Everything under /airia is forwarded by the
// dev server instead: Authorization is passed through as-is, and Origin/Referer
// are rewritten to the values Airia expects.
//
// The upstream host comes from the x-airia-target header, per request. That
// matters for two reasons: the base URL configured in Settings takes effect
// without restarting Vite, and feeds served by a sibling host (the MCP gateway
// at {tenant}.mcp-gateway.airia.ai) reach the right service.
//
// This is a hand-rolled middleware rather than server.proxy on purpose. Vite's
// proxy is http-proxy, which has no `router` option — that belongs to
// http-proxy-middleware — and http-proxy silently ignores options it doesn't
// know, so a per-request target configured that way is accepted and then never
// applied. Every request lands on the single static `target` instead, which is
// invisible until two feeds need two different hosts.
const DEFAULT_TARGET = process.env.AIRIA_API_URL || 'https://demo.api.airia.ai'

// The UI origin Airia expects, derived from whichever service host is being
// called: demo.api.airia.ai and demo.mcp-gateway.airia.ai both belong to the UI
// at demo.airia.ai. Keep the tenant label and the registrable domain, drop the
// service labels in between.
function uiOrigin(target) {
  try {
    const { hostname } = new URL(target)
    const parts = hostname.split('.')
    return parts.length > 3 ? `https://${[parts[0], ...parts.slice(-2)].join('.')}` : `https://${hostname}`
  } catch {
    return 'https://demo.airia.ai'
  }
}

// Headers worth forwarding upstream. Everything else (host, origin, referer,
// cookies, sec-*) is either set below or deliberately dropped.
const FORWARD = ['authorization', 'x-api-key', 'accept', 'content-type', 'x-correlation-id']

function airiaProxy() {
  return {
    name: 'airia-proxy',
    configureServer(server) {
      server.middlewares.use('/airia', async (req, res) => {
        const target = req.headers['x-airia-target'] || DEFAULT_TARGET
        let upstream
        try {
          upstream = new URL(req.url, target)
        } catch {
          res.statusCode = 400
          return res.end('Bad x-airia-target')
        }

        const ui = uiOrigin(target)
        const headers = { origin: ui, referer: `${ui}/` }
        for (const h of FORWARD) if (req.headers[h]) headers[h] = req.headers[h]

        // Only GET is used today; read a body for anything else so the proxy
        // stays honest if that changes.
        let body
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          const chunks = []
          for await (const c of req) chunks.push(c)
          body = Buffer.concat(chunks)
        }

        try {
          const r = await fetch(upstream, { method: req.method, headers, body })
          res.statusCode = r.status
          for (const h of ['content-type', 'www-authenticate']) {
            const v = r.headers.get(h)
            if (v) res.setHeader(h, v)
          }
          // Which service actually answered — the thing that was impossible to
          // see when the target was silently static.
          res.setHeader('x-airia-upstream', upstream.host)
          res.end(Buffer.from(await r.arrayBuffer()))
        } catch (e) {
          res.statusCode = 502
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: `Could not reach ${upstream.host}: ${e.message}` }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), airiaProxy()],
  server: { port: 3000 },
})
