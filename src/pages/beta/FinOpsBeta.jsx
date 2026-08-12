import { Link } from 'react-router-dom'
import BetaShell from '../../components/BetaShell'
import Kpi from '../../components/Kpi'
import Donut from '../../components/Donut'
import { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, answered as feedAnswered } from '../../lib/useDashboardFeeds'

const nf = new Intl.NumberFormat()
const money = (n) => `$${nf.format(Math.round(Number(n) || 0))}`
const FEEDS = ['cost-users', 'cost-agents', 'cost-models', 'users', 'budget-evaluations', 'budget-spend-chart']

const DONUT_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b']

// The FinOps persona's view: spend cut by identity, agent, and model; budgets
// against their limits; and the money burned on executions that never
// succeed — spend by identity and workflow, per the SAIG framing.
export default function FinOpsBeta() {
  const hook = useDashboardFeeds(FEEDS, { allowDemo: true })
  const { results } = hook

  const userById = new Map(rowsOf(results['users']).map((u) => [u.id, u]))
  const costUsers = [...rowsOf(results['cost-users'])].sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0))
  const maxUserCost = costUsers[0]?.totalCost || 1

  const agents = [...rowsOf(results['cost-agents'])].sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0))
  const maxAgentCost = agents[0]?.totalCost || 1
  // Spend with zero successful outcomes — the cleanest waste signal the
  // rollups expose.
  const wasted = agents.filter((a) => a.successRate === 0 && (a.totalExecutions || 0) > 0)
  const wastedCost = wasted.reduce((n, a) => n + (Number(a.totalCost) || 0), 0)

  const models = [...rowsOf(results['cost-models'])].sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0))
  const modelSpend = models.reduce((n, m) => n + (Number(m.totalCost) || 0), 0)
  const totalTokens = models.reduce((n, m) => n + (Number(m.totalInputTokens) || 0) + (Number(m.totalOutputTokens) || 0), 0)
  const slices = models.slice(0, 6).map((m, i) => ({ key: m.modelName, label: m.modelName, value: Number(m.totalCost) || 0, color: DONUT_COLORS[i] }))
  const restSpend = models.slice(6).reduce((n, m) => n + (Number(m.totalCost) || 0), 0)
  if (restSpend > 0) slices.push({ key: 'other', label: `${models.length - 6} more`, value: restSpend, color: DONUT_COLORS[6] })

  const budgets = [...rowsOf(results['budget-evaluations'])].sort((a, b) => (b.percentUsed || 0) - (a.percentUsed || 0))
  const budgetsBlocked = budgets.filter((b) => /block/i.test(String(b.result || '')))
  const budgetsWarning = budgets.filter((b) => /warn/i.test(String(b.result || '')))

  const buckets = rowsOf(results['budget-spend-chart'])
  const maxBucket = Math.max(...buckets.map((b) => (b.counted || 0) + (b.warning || 0) + (b.blocked || 0)), 1)

  return (
    <BetaShell betaId="finops-spend" provenanceId="finops-spend" hook={hook}
      title="FinOps · Spend by Identity"
      subtitle="Where the AI money goes — by person, agent, and model — with budgets against their limits and the spend that bought nothing.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Model spend, 30d" value={feedAnswered(results['cost-models']) ? money(modelSpend) : '—'}
          sub="sum of the loaded Cost by Model rows" hint="A floor: sums the loaded page of /metrics/api/v1/Insights/aggregated/models — the /totals sibling reports the tenant-wide figure" />
        <Kpi label="Tokens, 30d" value={feedAnswered(results['cost-models']) ? nf.format(totalTokens) : '—'} sub="input + output across loaded models" />
        <Kpi label="Spend with zero outcomes" value={feedAnswered(results['cost-agents']) ? money(wastedCost) : '—'}
          tone={wastedCost ? 'bad' : 'ok'}
          sub={wasted.length ? `${wasted.length} agent${wasted.length === 1 ? '' : 's'} at 0% success` : 'no agent at 0% success'} />
        <Kpi label="Budgets blocking" value={feedAnswered(results['budget-evaluations']) ? nf.format(budgetsBlocked.length) : '—'}
          tone={budgetsBlocked.length ? 'bad' : 'ok'}
          sub={budgetsWarning.length ? `plus ${budgetsWarning.length} in warning` : 'requests being refused'} />
        <Kpi label="Identities with spend" value={feedAnswered(results['cost-users']) ? nf.format(costUsers.length) : '—'} sub="30-day per-user rollup" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Spend by identity" sub="The 30-day per-user rollup joined to the directory. Click through for the user's estate.">
          {costUsers.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No per-user cost rollup loaded.</div>
          ) : (
            <div className="mt-3 space-y-1">
              {costUsers.slice(0, 8).map((c) => {
                const person = userById.get(c.userId)
                const name = person ? `${person.firstName} ${person.lastName}` : c.userId
                const row = (
                  <>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">
                      {(person ? `${person.firstName?.[0] || ''}${person.lastName?.[0] || ''}` : String(c.userId).slice(0, 2)).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">{name}</span>
                      <span className="mt-0.5 block w-full"><Bar value={c.totalCost || 0} max={maxUserCost} className="bg-emerald-500" /></span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold tabular-nums text-slate-700">{money(c.totalCost)}</span>
                      <span className="block text-[10px] text-slate-400">{nf.format(c.totalExecutions || 0)} runs</span>
                    </span>
                  </>
                )
                return person ? (
                  <Link key={c.userId} to={`/insights/ai-discovery/user/${encodeURIComponent(person.email)}`}
                    className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-50">{row}</Link>
                ) : (
                  <div key={c.userId} className="flex items-center gap-3 px-2 py-1.5" title="Not resolvable from the loaded directory page">{row}</div>
                )
              })}
            </div>
          )}
          <GapNote>
            Rows key on userId only — names come from joining the loaded directory page. Reco cuts spend by department; no Airia feed carries one, so identity is the finest honest cut.
          </GapNote>
        </Panel>

        <Panel title="Spend by agent" sub="The 30-day per-agent rollup. Red rows spend with a 0% success rate.">
          {agents.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No per-agent cost rollup loaded.</div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {agents.slice(0, 8).map((a) => {
                const failing = a.successRate === 0 && (a.totalExecutions || 0) > 0
                return (
                  <div key={a.agentName}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-sm ${failing ? 'font-medium text-red-600' : 'text-slate-700'}`}>
                        {a.agentName}
                        {failing && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-red-200">paying for failure</span>}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {money(a.totalCost)} · {nf.format(a.totalExecutions || 0)} runs
                      </span>
                    </div>
                    <Bar value={a.totalCost || 0} max={maxAgentCost} className={failing ? 'bg-red-400' : 'bg-sky-500'} />
                  </div>
                )
              })}
            </div>
          )}
          <GapNote>
            The tenant-wide Cost by Agent call is documented but unconfirmed — Airia's own UI always scopes it to a project, so treat these rows as the loaded page.
          </GapNote>
        </Panel>

        <Panel title="Spend by model" sub="Which models the money actually buys.">
          {models.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No per-model cost rollup loaded.</div>
          ) : (
            <div className="mt-3 flex items-center gap-4">
              <Donut size={150} thickness={20} slices={slices} centerValue={money(modelSpend)} centerLabel="30d, loaded rows" />
              <div className="min-w-0 flex-1 space-y-1.5">
                {slices.map((s) => (
                  <div key={s.key} className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-600"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} /><span className="truncate">{s.label}</span></span>
                    <span className="shrink-0 tabular-nums text-slate-500">{money(s.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="mb-1 grid gap-4 lg:grid-cols-2">
        <Panel title="Budgets against limits" sub="Each budget's spend against its cap, with the threshold marked. Breaches are auto-queued in Remediation.">
          {budgets.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No budget evaluations loaded.</div>
          ) : (
            <div className="mt-3 space-y-3">
              {budgets.map((b) => {
                const pct = Math.min(100, b.percentUsed ?? 0)
                const over = /block/i.test(String(b.result || ''))
                const warn = /warn/i.test(String(b.result || ''))
                return (
                  <div key={b.budgetName}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-sm text-slate-700">
                        {b.budgetName}
                        <span className="ml-1.5 text-[11px] text-slate-400">{b.level} · {b.period}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {money(b.spent)} / {money(b.limit)}
                        <span className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${over ? 'bg-red-50 text-red-700 ring-red-200' : warn ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}>{b.result}</span>
                      </span>
                    </div>
                    <div className="relative mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${over ? 'bg-red-500' : warn ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                      {b.thresholdPercent != null && (
                        <span className="absolute top-0 h-full w-0.5 bg-slate-400" style={{ left: `${Math.min(100, b.thresholdPercent)}%` }} title={`warning threshold ${b.thresholdPercent}%`} />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <GapNote>
            The budget feeds come from the live OpenAPI spec (path confirmed by probe), not a captured session — documented, unconfirmed. A blocked budget refuses requests: that shows up as failures, not just cost.
          </GapNote>
        </Panel>

        <Panel title="Daily charged spend" sub="Per-day buckets from the budget evaluation feed — counted, in warning, and blocked-attempted.">
          {buckets.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No spend chart loaded.</div>
          ) : (
            <>
              <div className="mt-4 flex h-36 items-end gap-1.5">
                {buckets.map((b) => {
                  const total = (b.counted || 0) + (b.warning || 0) + (b.blocked || 0)
                  return (
                    <div key={b.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                      title={`${b.date}: ${money(b.counted)} counted · ${money(b.warning)} warning · ${money(b.blocked)} blocked`}>
                      <div className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(total / maxBucket) * 85}%`, minHeight: total ? 4 : 0 }}>
                        {(b.counted || 0) > 0 && <div style={{ background: '#10b981', flexGrow: b.counted }} />}
                        {(b.warning || 0) > 0 && <div style={{ background: '#f59e0b', flexGrow: b.warning }} />}
                        {(b.blocked || 0) > 0 && <div style={{ background: '#ef4444', flexGrow: b.blocked }} />}
                      </div>
                      <span className="text-[9px] text-slate-300">{String(b.date).slice(8, 10)}</span>
                    </div>
                  )
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-emerald-500" />Counted</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-amber-400" />In warning</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-red-500" />Blocked attempts</span>
                <Link to="/insights/remediation" className="ml-auto font-semibold text-indigo-600 hover:underline">Budget breaches in Remediation →</Link>
              </div>
            </>
          )}
        </Panel>
      </div>
    </BetaShell>
  )
}
