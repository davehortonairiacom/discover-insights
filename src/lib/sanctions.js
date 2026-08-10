// The sanction register: the CISO's local record of which observed AI apps
// are sanctioned, blocked, or diverted to a sanctioned alternative. Local by
// necessity, not by choice — no Airia feed carries a sanction-state field,
// and the Browser Policy lists (block / redirect mappings) have no captured
// endpoint. Same stance as appActions: annotations of intent, labelled as
// such, cleared with one button. Divert mirrors the redirectMappings concept
// the Airia browser policy documents.
import { useEffect, useState } from 'react'

const KEY = 'discovery.sanctions'
const EVENT = 'airia:sanctions'

// Governance tiers, most-governed first. An app lands in exactly one, by the
// first rule that matches — the rules are printed wherever the tiers appear.
export const TIERS = [
  { id: 'sanctioned', label: 'Sanctioned', governed: true, color: '#10b981', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    desc: 'Approved in the local register' },
  { id: 'diverted', label: 'Diverted', governed: true, color: '#0ea5e9', chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    desc: 'Users redirected to a sanctioned alternative (local register)' },
  { id: 'blocked', label: 'Blocked', governed: true, color: '#64748b', chip: 'bg-slate-100 text-slate-600 ring-slate-300',
    desc: 'Blocked in the local register' },
  { id: 'enforced', label: 'Policy-enforced', governed: true, color: '#8b5cf6', chip: 'bg-violet-50 text-violet-700 ring-violet-200',
    desc: 'Policy acted on ≥50% of its observed traffic in the loaded window' },
  { id: 'visible', label: 'Visible, unmanaged', governed: false, color: '#f59e0b', chip: 'bg-amber-50 text-amber-700 ring-amber-200',
    desc: 'Seen by the endpoint agent or holding OAuth grants — but no policy governs it' },
  { id: 'shadow', label: 'Shadow', governed: false, color: '#ef4444', chip: 'bg-red-50 text-red-700 ring-red-200',
    desc: 'Browser-monitored traffic only' },
]
export const tierMeta = (id) => TIERS.find((t) => t.id === id)

// One classifier, used by the dashboard and the remediation derivation, so
// the two can never disagree about what counts as governed.
export function classifyApp({ sanction, enforcedShare = 0, onEndpoint = false, hasGrant = false }) {
  if (sanction?.state === 'sanctioned') return 'sanctioned'
  if (sanction?.state === 'diverted') return 'diverted'
  if (sanction?.state === 'blocked') return 'blocked'
  if (enforcedShare >= 0.5) return 'enforced'
  if (onEndpoint || hasGrant) return 'visible'
  return 'shadow'
}

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const write = (all) => {
  try { Object.keys(all).length ? localStorage.setItem(KEY, JSON.stringify(all)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT))
}

// state: 'sanctioned' | 'blocked' | 'diverted' (with extra.divertTo) | null to undo.
export function setSanction(app, state, extra = {}) {
  const all = read()
  if (!state) delete all[app]
  else all[app] = { state, ...extra, at: new Date().toISOString() }
  write(all)
}

export const clearSanctions = () => write({})

export function useSanctions() {
  const [state, setState] = useState(read)
  useEffect(() => {
    const f = () => setState(read())
    window.addEventListener(EVENT, f)
    return () => window.removeEventListener(EVENT, f)
  }, [])
  return state
}

export const sanctionFor = (sanctions, app) => sanctions[app] || null
export const sanctionCount = (sanctions) => Object.keys(sanctions).length
