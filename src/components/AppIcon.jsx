import { useState } from 'react'

// Domains for well-known AI apps, used only when no browser event in the
// loaded window carries the app's domain itself.
const KNOWN_DOMAINS = {
  claude: 'claude.ai', chatgpt: 'chatgpt.com', openai: 'openai.com', cursor: 'cursor.com',
  gemini: 'gemini.google.com', copilot: 'copilot.microsoft.com', perplexity: 'perplexity.ai',
  deepseek: 'deepseek.com', make: 'make.com', lovable: 'lovable.dev', midjourney: 'midjourney.com',
  mistral: 'mistral.ai', grok: 'grok.com', huggingface: 'huggingface.co', notion: 'notion.so',
}

export const normApp = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// Latest event domain per application, from a page of browser events.
export function domainsFromEvents(events) {
  const map = new Map()
  for (const e of events) {
    if (!e.sourceApplication || !e.domain) continue
    const t = new Date(e.timestamp).getTime()
    const prev = map.get(e.sourceApplication)
    if (!prev || t > prev.t) map.set(e.sourceApplication, { t, domain: e.domain })
  }
  return new Map([...map].map(([app, v]) => [app, v.domain]))
}

// Domain for an app: what its own events say, else the known-name fallback.
export function appDomain(name, eventDomains) {
  const fromEvents = eventDomains?.get?.(name)
  if (fromEvents) return fromEvents
  const n = normApp(name)
  const hit = Object.keys(KNOWN_DOMAINS).find((k) => n.includes(k))
  return hit ? KNOWN_DOMAINS[hit] : null
}

// App icon: favicon fetched by domain, letter avatar when there is no domain
// or the fetch fails. The hue is a stable hash of the name so an app keeps
// its colour between runs.
export default function AppIcon({ name, domain, className = 'h-8 w-8' }) {
  const [failed, setFailed] = useState(false)
  const letter = String(name || '?').trim().charAt(0).toUpperCase()
  const hue = [...String(name || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)
  return (
    <span className={`flex ${className} shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200`}>
      {domain && !failed ? (
        <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
          alt="" className="h-5 w-5" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span className="text-xs font-bold" style={{ color: `hsl(${hue} 60% 45%)` }}>{letter}</span>
      )}
    </span>
  )
}
