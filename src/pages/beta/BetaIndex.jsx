import { Link } from 'react-router-dom'
import { BETA, PERSONAS, betaByPersona, betaReadiness } from '../../lib/insightsBeta'
import { feedById } from '../../lib/feeds'

const STATUS = {
  live: { label: 'Buildable', cls: 'bg-emerald-50 text-emerald-700' },
  partial: { label: 'Partial', cls: 'bg-amber-50 text-amber-700' },
  gap: { label: 'Gap', cls: 'bg-red-50 text-red-700' },
}

// Index of the beta dashboards, each modeled on a competitor screen, with the
// widget-by-widget mapping from what Reco shows to the Airia feed that supplies
// it — or the reason nothing does.
export default function BetaIndex() {
  return (
    <div>
      <div className="mb-4">
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          Insights Beta
          <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">Beta</span>
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Dashboards derived from Reco's AI-governance screens (demo.us.reco.ai) and the gap-analysis recommendations built on them, rebuilt on the Airia feeds in the catalog and grouped by the persona each one serves. Each widget maps to the feed that supplies it; where no feed does, the gap is stated rather than approximated. The Remediation Center closes the loop: findings from every dashboard land in one queue with tracked statuses.
        </p>
      </div>

      {PERSONAS.map((p) => {
        const items = betaByPersona(p.id)
        return (
          <section key={p.id} className="mb-6">
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <h2 className="text-sm font-semibold text-slate-800">{p.name}</h2>
              <span className="text-xs text-slate-400">{p.blurb}</span>
            </div>
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                No beta dashboard yet. Nearest signals: {p.nearestSignals}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((b) => {
                  const state = betaReadiness(b)
                  const liveFeeds = b.feeds.filter((id) => feedById(id)?.verified === 'live').length
                  return (
                    <Link key={b.id} to={`/beta/${b.id}`}
                      className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-indigo-300">
                      <div className="flex items-start gap-2">
                        <span className="min-w-0 flex-1 text-sm font-semibold text-slate-800 group-hover:text-indigo-700">{b.name}</span>
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${state === 'ready' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                          {state === 'ready' ? 'All feeds live' : 'Some unconfirmed'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{b.source}</p>
                      <p className="mt-1.5 line-clamp-3 flex-1 text-xs text-slate-500">{b.headline}</p>
                      <div className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
                        {b.feeds.length} feeds · {liveFeeds} verified live · {b.widgets.filter((w) => w.status === 'gap').length} stated gaps
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}

      {BETA.map((b) => (
        <section key={b.id} className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">{b.name}</h2>
              <p className="mt-0.5 text-xs text-slate-400">{b.source}</p>
            </div>
            <Link to={`/beta/${b.id}`} className="text-xs font-semibold text-indigo-600 hover:underline">Open dashboard →</Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 pr-4 font-semibold">Their widget</th>
                  <th className="pb-2 pr-4 font-semibold">Airia source</th>
                  <th className="pb-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {b.widgets.map((w) => (
                  <tr key={w.reco} className="border-b border-slate-100 align-top last:border-0">
                    <td className="py-2 pr-4 text-slate-700">{w.reco}</td>
                    <td className="py-2 pr-4 text-xs text-slate-500">{w.airia}</td>
                    <td className="py-2">
                      <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium ${STATUS[w.status].cls}`}>{STATUS[w.status].label}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  )
}
