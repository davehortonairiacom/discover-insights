import { Link } from 'react-router-dom'
import Kpi from '../../components/Kpi'
import TrendChart from '../../components/TrendChart'
import BetaShell from '../../components/BetaShell'
import AppIcon, { domainsFromEvents, appDomain } from '../../components/AppIcon'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf, isSample } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const FEEDS = ['shadow-ai-top-apps', 'users', 'inventory-agents', 'inventory-external-agents', 'cost-agents', 'cost-users', 'gateway-monitoring', 'browser-events']

// Reco's executive Discovery view: adoption trends, top AI apps by employee
// penetration, agent population, and the platforms hosting it. Same widgets
// here, with Airia's own populations — and floors labelled as floors.
export default function ExecAdoptionBeta() {
  const hook = useDashboardFeeds(FEEDS)
  const { results } = hook

  const apps = rowsOf(results['shadow-ai-top-apps'])
  const usersPop = popOf(results['users'])
  const usersSampled = isSample(results['users'])
  const pctOfUsers = (n) => (usersPop ? Math.round((n / usersPop) * 100) : null)

  const agentsRegistered = popOf(results['inventory-agents'])
  const agentsDiscovered = popOf(results['inventory-external-agents'])

  // Platforms hosting agents — group both inventory pages by provider. Loaded
  // pages, so shares are of the page, not the population.
  const agentRows = [...rowsOf(results['inventory-agents']), ...rowsOf(results['inventory-external-agents'])]
  const byProvider = agentRows.reduce((acc, a) => {
    const k = a.provider || 'Unknown'
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})
  const platforms = Object.entries(byProvider).sort((a, b) => b[1] - a[1])
  const maxPlatform = platforms[0]?.[1] || 1

  const gateway = rowsOf(results['gateway-monitoring'])
  const modelsInTraffic = new Set(gateway.map((r) => r.requestModel).filter(Boolean)).size

  const busiest = [...rowsOf(results['cost-agents'])].sort((a, b) => (b.totalExecutions || 0) - (a.totalExecutions || 0)).slice(0, 8)
  const maxExec = busiest[0]?.totalExecutions || 1

  // Adoption by user: the 30-day per-user rollup, joined to the directory for
  // an email. cost-users rows key on userId only.
  const userById = new Map(rowsOf(results['users']).map((u) => [u.id, u]))
  const adopters = [...rowsOf(results['cost-users'])].sort((a, b) => (b.totalExecutions || 0) - (a.totalExecutions || 0)).slice(0, 8)
  const maxAdopter = adopters[0]?.totalExecutions || 1

  const eventDomains = domainsFromEvents(rowsOf(results['browser-events']))

  // Reco trends adoption over months; one page of events is the honest window
  // this app has. Cumulative events across it, labelled as such.
  const eventPoints = rowsOf(results['browser-events'])
    .map((e) => new Date(e.timestamp))
    .filter((d) => !Number.isNaN(+d))
    .sort((a, b) => a - b)
    .map((date, i) => ({ date, value: i + 1 }))

  const maxApp = Math.max(...apps.map((a) => a.uniqueUserCount || 0), 1)

  return (
    <BetaShell betaId="exec-adoption" hook={hook}
      title="Executive · AI Adoption"
      subtitle="The estate at a glance — apps by reach, the agent population, models in live traffic, and who is adopting fastest.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="AI apps observed" value={results['shadow-ai-top-apps'] ? nf.format(apps.length) : '—'}
          sub="top-apps window (server caps at 20)"
          hint="/v1/ShadowAiEvents/analytics/top-apps — server-side aggregation of the busiest apps" />
        <Kpi label="AI agents" value={agentsRegistered != null || agentsDiscovered != null ? nf.format((agentsRegistered || 0) + (agentsDiscovered || 0)) : '—'}
          sub={`${agentsRegistered != null ? nf.format(agentsRegistered) : '?'} registered · ${agentsDiscovered != null ? nf.format(agentsDiscovered) : '?'} discovered outside`}
          hint="assets.totalCount from /v1/AiAssets — server-reported populations, not page counts" />
        <Kpi label="Models in traffic" value={results['gateway-monitoring'] ? nf.format(modelsInTraffic) : '—'}
          sub="distinct models, latest gateway page"
          hint="requestModel across the newest page of /v1/Feed/gateway/v2 — /v1/Feed/gateway/v2/models reports 43 all-time on the demo tenant" />
        <Kpi label="Active AI users, 30d" value={results['cost-users'] ? nf.format(popOf(results['cost-users'])) : '—'}
          sub={usersPop ? `of ${nf.format(usersPop)} directory users${usersSampled ? '' : ' (first page)'}` : 'directory size unknown'}
          hint="Users with executions in the 30-day metrics rollup" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Top AI apps" sub={`Unique users per app${usersPop ? `, penetration against ${nf.format(usersPop)} directory users` : ''}.`}>
          {apps.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No apps observed.</div> : (
            <div className="mt-3 space-y-2.5">
              {[...apps].sort((a, b) => (b.uniqueUserCount || 0) - (a.uniqueUserCount || 0)).slice(0, 10).map((a) => (
                <div key={a.sourceApplication} className="flex items-center gap-2.5">
                  <Link to={`/beta/ai-discovery/${encodeURIComponent(a.sourceApplication)}`} title={`Open detailed insights for ${a.sourceApplication}`}>
                    <AppIcon name={a.sourceApplication} domain={appDomain(a.sourceApplication, eventDomains)} className="h-7 w-7" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm text-slate-700">{a.sourceApplication}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {nf.format(a.uniqueUserCount || 0)} users
                        {pctOfUsers(a.uniqueUserCount || 0) != null && <span className="ml-1 text-slate-400">· {pctOfUsers(a.uniqueUserCount || 0)}%</span>}
                      </span>
                    </div>
                    <Bar value={a.uniqueUserCount || 0} max={maxApp} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Agentic platforms" sub="Where the agent population sits, grouped by provider across the loaded inventory pages.">
          {platforms.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No agent inventory.</div> : (
            <div className="mt-3 space-y-2.5">
              {platforms.slice(0, 10).map(([provider, n]) => (
                <div key={provider}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{provider}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">{nf.format(n)} · {Math.round((n / agentRows.length) * 100)}%</span>
                  </div>
                  <Bar value={n} max={maxPlatform} className="bg-violet-500" />
                </div>
              ))}
              <div className="text-[11px] text-slate-400">Share of the {nf.format(agentRows.length)} loaded agents — pages, not the {agentsRegistered != null && agentsDiscovered != null ? nf.format(agentsRegistered + agentsDiscovered) : '—'} population.</div>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Browser AI activity" sub="Cumulative events across the newest page — the honest window, not a history.">
          <div className="mt-3">
            <TrendChart points={eventPoints} label="Cumulative browser AI events" />
          </div>
          <GapNote>
            Reco trends apps and agents over 90 days. Building that here needs the pagination walk (or a persisted harvest) Discovery deliberately doesn't do yet — one page is a window, and it's labelled as one.
          </GapNote>
        </Panel>

        <Panel title="Busiest agents, 30d" sub="Executions from the Cost by Agent rollup, with reliability.">
          {busiest.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No agent activity.</div> : (
            <div className="mt-3 space-y-2.5">
              {busiest.map((a) => (
                <div key={a.agentName || a.agentId}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{a.agentName || '—'}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {nf.format(a.totalExecutions || 0)}
                      {(a.successRate ?? null) != null && (
                        <span className={`ml-1 ${a.successRate === 0 ? 'text-red-500' : 'text-slate-400'}`}>· {Math.round(a.successRate)}% ok</span>
                      )}
                    </span>
                  </div>
                  <Bar value={a.totalExecutions || 0} max={maxExec} className="bg-sky-500" />
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Adoption by user" sub="Executions per user over 30 days, joined to the directory.">
          {adopters.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No per-user activity.</div> : (
            <div className="mt-3 space-y-2.5">
              {adopters.map((u) => (
                <div key={u.userId}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{userById.get(u.userId)?.email || u.userId}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">{nf.format(u.totalExecutions || 0)} · {nf.format(u.uniqueAgents || 0)} agents</span>
                  </div>
                  <Bar value={u.totalExecutions || 0} max={maxAdopter} className="bg-emerald-500" />
                </div>
              ))}
            </div>
          )}
          <GapNote>
            Reco cuts this by department. No feed in the catalog carries a department or org-unit field — per-user is the finest join Airia exposes.
          </GapNote>
        </Panel>
      </div>
    </BetaShell>
  )
}
