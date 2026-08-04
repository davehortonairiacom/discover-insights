import Kpi from '../../components/Kpi'
import DashShell, { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, popOf } from '../../lib/useDashboardFeeds'
import { loadCodeScanStats } from '../../lib/codescan'
import { airiaFetch, pick } from '../../lib/airia'

const nf = new Intl.NumberFormat()
const FEEDS = ['inventory-models', 'cost-models']

// Model names differ per surface: the registry says "Claude 3.5 Sonnet", the
// gateway logs "anthropic.claude-3-5-sonnet-20240620-v1:0". Canonicalise
// conservatively — lowercase, strip separators and vendor/version noise — and
// match by containment either way. Anything unmatched stays unmatched; a wrong
// join here would invent a governance conclusion.
const canon = (s) => String(s || '').toLowerCase()
  .replace(/^(anthropic|openai|google|meta|mistral|amazon|bedrock|azure|us|eu)[./]/g, '')
  .replace(/:0$|-v\d+:\d+$/g, '')
  .replace(/[^a-z0-9]/g, '')
const matches = (a, b) => a && b && (a.includes(b) || b.includes(a))

export default function ModelDeprecationDashboard() {
  const hook = useDashboardFeeds(FEEDS, {
    extra: async (signal) => {
      const [traffic, code] = await Promise.all([
        // Bare array of the distinct model strings seen in gateway traffic.
        airiaFetch('/v1/Feed/gateway/v2/models', { signal }).catch(() => null),
        airiaFetch('/v1/CodeScanner/repositories', { query: { pageNumber: 1, pageSize: 50 }, signal })
          .then((j) => loadCodeScanStats(pick(j, 'items'), { signal })).catch(() => null),
      ])
      return { traffic: Array.isArray(traffic) ? traffic : null, code }
    },
  })
  const { results, extras } = hook

  const registered = rowsOf(results['inventory-models'])
  const spend = rowsOf(results['cost-models'])
  const traffic = extras?.traffic || []
  const inCodeRefs = extras?.code?.totals?.ModelReference ?? null

  // Cross-reference the three surfaces on canonical names.
  const regCanon = registered.map((m) => ({ m, c: canon(m.displayName || m.genericId) }))
  const trafficRows = traffic.map((t) => {
    const hit = regCanon.find((r) => matches(r.c, canon(t)))
    return { name: t, registered: Boolean(hit) }
  })
  const unregisteredInTraffic = trafficRows.filter((t) => !t.registered)
  const dormant = regCanon.filter((r) => !traffic.some((t) => matches(r.c, canon(t))) && !spend.some((s) => matches(r.c, canon(s.modelName))))

  const topSpend = [...spend].sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0)).slice(0, 8)
  const maxCost = topSpend[0]?.totalCost || 1

  const providers = spend.reduce((acc, s) => { const p = s.aiProviderType || '—'; acc[p] = (acc[p] || 0) + (s.totalCost || 0); return acc }, {})

  return (
    <DashShell insightId="model-deprecation" hook={hook}
      title="Model dependency & exposure"
      subtitle="Which models the estate depends on — registered, actually used, and referenced in code.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Registered models" value={results['inventory-models'] ? nf.format(popOf(results['inventory-models'])) : '—'} sub="/v1/AiAssets model inventory" />
        <Kpi label="Seen in gateway traffic" value={extras?.traffic ? nf.format(traffic.length) : '—'} sub="distinct model strings, all-time" />
        <Kpi label="With spend, 30d" value={results['cost-models'] ? nf.format(popOf(results['cost-models'])) : '—'} sub="from the cost rollup window" />
        <Kpi label="In traffic, unregistered" value={extras?.traffic ? nf.format(unregisteredInTraffic.length) : '—'}
          sub="used through the gateway, absent from inventory" tone={unregisteredInTraffic.length ? 'bad' : 'ok'}
          hint="Conservative name match — an unmatched name may be a naming mismatch rather than a genuinely unregistered model" />
        <Kpi label="Model refs in code" value={inCodeRefs != null ? nf.format(inCodeRefs) : '—'}
          sub={inCodeRefs != null ? 'hard-coded model strings, latest scans' : 'statistics chain unavailable'} tone="warn" />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Top models by spend, 30 days" sub="Gateway weighting: token spend is the dependency measure.">
          {topSpend.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No spend data.</div> : (
            <div className="mt-3 space-y-2.5">
              {topSpend.map((s) => (
                <div key={s.modelName}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-xs text-slate-700">{s.modelName}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      ${(s.totalCost || 0).toFixed(2)} · {nf.format(s.totalExecutions || 0)} runs
                    </span>
                  </div>
                  <Bar value={s.totalCost || 0} max={maxCost} />
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(providers).sort((a, b) => b[1] - a[1]).map(([p, c]) => (
              <span key={p} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{p} ${c.toFixed(0)}</span>
            ))}
          </div>
        </Panel>

        <Panel title="In traffic but not in inventory" sub="Models flowing through the gateway with no matching registered asset — governance has never seen them.">
          {!extras?.traffic ? <div className="py-8 text-center text-sm text-slate-400">Traffic model list unavailable.</div>
            : unregisteredInTraffic.length === 0 ? <div className="py-8 text-center text-sm text-emerald-600">Every traffic model matches a registered asset.</div> : (
              <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
                {unregisteredInTraffic.map((t) => (
                  <li key={t.name} className="rounded bg-red-50/60 px-2 py-1 font-mono text-xs text-slate-700">{t.name}</li>
                ))}
              </ul>
            )}
          <GapNote>
            Matching is by conservative name canonicalisation, both directions. A listed model may be a naming mismatch — treat this as a review queue, not a verdict. Deprecation dates exist in no feed; flagging end-of-life models needs a provider deprecation list joined externally.
          </GapNote>
        </Panel>
      </div>

      <Panel title="Registered but idle" sub="In the inventory, with no gateway traffic ever and no spend in the window — candidates for cleanup rather than risk.">
        {dormant.length === 0 ? <div className="py-6 text-center text-sm text-slate-400">Every registered model shows usage.</div> : (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {dormant.slice(0, 40).map(({ m }) => (
              <span key={m.genericId || m.displayName} className="rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-600">{m.displayName || m.genericId}</span>
            ))}
            {dormant.length > 40 && <span className="text-xs text-slate-400">+ {dormant.length - 40} more</span>}
          </div>
        )}
      </Panel>
    </DashShell>
  )
}
