import { Link } from 'react-router-dom'
import Kpi from '../../components/Kpi'
import BetaShell from '../../components/BetaShell'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, isSample, daysSince, answered as feedAnswered } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const FEEDS = ['users', 'cost-agents', 'inventory-external-agents', 'constraint-rules', 'security-violations', 'dlp-violations', 'responsible-ai-violations', 'agent-constraint-enforcement']

const STALE_DAYS = 30
const isAdmin = (u) => /admin/i.test(JSON.stringify(u.roles ?? ''))

// Reco's governance view: identity hygiene, risky agents, compliance posture.
// The identity widgets come from /v1/Users; the compliance analog pairs the
// constraint rules with the violation feeds they produce.
export default function ExecGovernanceBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook

  const users = rowsOf(results['users'])
  const usersSampled = isSample(results['users'])
  const floorNote = usersSampled ? ' (first page — a floor)' : ''

  const former = users.filter((u) => u.isActive === false)
  const admins = users.filter(isAdmin)
  const inactiveAdmins = admins.filter((u) => {
    const d = u.lastLogin ? daysSince(u.lastLogin) : null
    return d == null || d > STALE_DAYS
  })
  const neverLoggedIn = users.filter((u) => !u.lastLogin)

  // Agents behaving badly: executing but never succeeding, over 30 days.
  const failingAgents = rowsOf(results['cost-agents'])
    .filter((a) => (a.totalExecutions || 0) > 0 && (a.successRate ?? 100) === 0)
    .sort((a, b) => (b.totalExecutions || 0) - (a.totalExecutions || 0))
  const maxFailing = failingAgents[0]?.totalExecutions || 1
  const agentsDiscovered = popOf(results['inventory-external-agents'])

  const rules = rowsOf(results['constraint-rules'])
  const violationFeeds = [
    ['security-violations', 'Security violations'],
    ['dlp-violations', 'DLP violations'],
    ['responsible-ai-violations', 'Responsible AI violations'],
    ['agent-constraint-enforcement', 'Constraint enforcement decisions'],
  ]

  return (
    <BetaShell betaId="exec-governance" provenanceId="exec-governance" hook={hook}
      title="Executive · Governance & Risk"
      subtitle="Identity hygiene, agents behaving badly, and the policy set against the violations it catches.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Former accounts" value={feedAnswered(results['users']) ? nf.format(former.length) : '—'}
          sub={`deactivated, still in the directory${floorNote}`}
          tone={former.length ? 'warn' : 'ok'}
          hint="isActive === false in /v1/Users. Airia sees its own directory — offboarding gaps in downstream SaaS are not visible to it." />
        <Kpi label="Inactive admins" value={feedAnswered(results['users']) ? nf.format(inactiveAdmins.length) : '—'}
          sub={`of ${admins.length} admins, no login in ${STALE_DAYS}d${floorNote}`}
          tone={inactiveAdmins.length ? 'bad' : 'ok'}
          hint={`Role contains "admin" and lastLogin is empty or older than ${STALE_DAYS} days`} />
        <Kpi label="Never logged in" value={feedAnswered(results['users']) ? nf.format(neverLoggedIn.length) : '—'}
          sub={`accounts with no login on record${floorNote}`}
          tone={neverLoggedIn.length ? 'warn' : 'ok'} />
        <Kpi label="High-risk agents" value={feedAnswered(results['cost-agents']) ? nf.format(failingAgents.length) : '—'}
          sub="executing at a 0% success rate, 30d"
          tone={failingAgents.length ? 'bad' : 'ok'}
          hint="totalExecutions > 0 with successRate 0 in the Cost by Agent rollup — running and never succeeding" />
        <Kpi label="Ungoverned agents" value={agentsDiscovered != null ? nf.format(agentsDiscovered) : '—'}
          sub="discovered outside Airia" tone={agentsDiscovered ? 'warn' : undefined}
          hint="ExternalAgent total from /v1/AiAssets — discovered is not governed" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Inactive admins" sub="Elevated privilege with no recent activity — review or revoke.">
          {!feedAnswered(results['users']) ? <div className="py-8 text-center text-sm text-slate-400">No user data.</div>
            : inactiveAdmins.length === 0 ? <div className="py-8 text-center text-sm text-emerald-600">Every admin logged in within {STALE_DAYS} days.</div> : (
              <div className="mt-3 space-y-2">
                {inactiveAdmins.slice(0, 8).map((u) => {
                  const d = u.lastLogin ? daysSince(u.lastLogin) : null
                  return (
                    <div key={u.id || u.email} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-0">
                      <span className="truncate text-sm text-slate-700">{u.email}</span>
                      <span className={`shrink-0 text-xs tabular-nums ${d == null ? 'text-red-500' : 'text-amber-600'}`}>
                        {d == null ? 'never logged in' : `${d}d since login`}
                      </span>
                    </div>
                  )
                })}
                {inactiveAdmins.length > 8 && <div className="text-xs text-slate-400">+ {inactiveAdmins.length - 8} more — <Link to="/feeds/users" className="text-indigo-600 hover:underline">full directory</Link></div>}
              </div>
            )}
          <GapNote>
            Reco also counts accounts without MFA. /v1/Users carries no MFA field — that state lives in Keycloak's admin API, which no captured feed exposes.
          </GapNote>
        </Panel>

        <Panel title="High-risk agents" sub="Running and never succeeding over the 30-day window.">
          {!feedAnswered(results['cost-agents']) ? <div className="py-8 text-center text-sm text-slate-400">No agent metrics.</div>
            : failingAgents.length === 0 ? <div className="py-8 text-center text-sm text-emerald-600">No agent is failing every execution.</div> : (
              <div className="mt-3 space-y-2.5">
                {failingAgents.slice(0, 8).map((a) => (
                  <div key={a.agentName || a.agentId}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm text-slate-700">{a.agentName || '—'}</span>
                      <span className="shrink-0 text-xs tabular-nums text-red-500">{nf.format(a.totalExecutions || 0)} runs · 0% ok</span>
                    </div>
                    <Bar value={a.totalExecutions || 0} max={maxFailing} className="bg-red-400" />
                  </div>
                ))}
              </div>
            )}
          <GapNote>
            Reco's definition adds excessive permissions, broad data access, and missing owners. Permission scopes per agent exist only behind the Cloud Connections drill — not in any list feed — so this view scores observable behaviour instead.
          </GapNote>
        </Panel>
      </div>

      <Panel title="Policy set vs violations" sub="The rules Airia enforces, next to what each violation feed returned.">
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg bg-slate-50 px-3 py-2.5">
            <div className="text-xs text-slate-500">Active constraint rules</div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{feedAnswered(results['constraint-rules']) ? nf.format(rules.length) : '—'}</div>
            <div className="text-[11px] text-slate-400">/v1/Constraint, includeGlobal</div>
          </div>
          {violationFeeds.map(([id, label]) => {
            const r = results[id]
            return (
              <div key={id} className="rounded-lg bg-slate-50 px-3 py-2.5">
                <div className="text-xs text-slate-500">{label}</div>
                <div className={`mt-0.5 text-xl font-semibold tabular-nums ${r?.status === 'error' ? 'text-slate-300' : (popOf(r) || 0) > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
                  {r?.status === 'ok' ? nf.format(popOf(r)) : r?.status === 'error' ? 'n/a' : '—'}
                </div>
                <div className="text-[11px] text-slate-400">{r?.status === 'error' ? 'endpoint unconfirmed' : isSample(r) ? 'server total' : 'loaded page'}</div>
              </div>
            )
          })}
        </div>
        <GapNote>
          Reco reports pass-rates per compliance framework (CIS, HIPAA, NIST 800-53, SOC2). No Airia feed maps checks to frameworks — this panel shows the enforcement machinery instead, and the three violation feeds are documented-not-confirmed until a run proves them.
        </GapNote>
      </Panel>
    </BetaShell>
  )
}
