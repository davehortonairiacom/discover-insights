// Manual per-user-per-app overrides: revoke an OAuth token, block an app for a
// user in the browser or on the endpoint. Stored locally and labelled as such —
// Airia documents a revoke route (POST /v1/spm/integrations/records/{id}/revoke)
// but the browser/endpoint block lists have no captured endpoint, so these are
// annotations of intent, not tenant mutations. Cleared with one button.
import { useEffect, useState } from 'react'

const KEY = 'discovery.appActions'
const EVENT = 'airia:app-actions'

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const write = (all) => {
  try { Object.keys(all).length ? localStorage.setItem(KEY, JSON.stringify(all)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT))
}

export const actionKey = (app, user) => `${app}|${user}`

export function setAction(app, user, patch) {
  const all = read()
  const k = actionKey(app, user)
  const next = { ...all[k], ...patch }
  // A patch that unsets every flag removes the record entirely.
  if (Object.values(next).some(Boolean)) all[k] = next
  else delete all[k]
  write(all)
}

export const clearActions = () => write({})

export function useAppActions() {
  const [actions, setActions] = useState(read)
  useEffect(() => {
    const f = () => setActions(read())
    window.addEventListener(EVENT, f)
    return () => window.removeEventListener(EVENT, f)
  }, [])
  return actions
}

export const actionFor = (actions, app, user) => actions[actionKey(app, user)] || {}
export const overrideCount = (actions, app) =>
  Object.keys(actions).filter((k) => (app ? k.startsWith(`${app}|`) : true)).length
