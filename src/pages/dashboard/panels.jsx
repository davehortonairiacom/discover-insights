import { Link } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import { Panel } from '../../components/DashShell'
import { StatCard } from '../../components/ShadowShell'
import { GOVERNANCE_UNITS } from '../../lib/dashboards'
import { deltaOf } from '../../lib/snapshots'
import Donut from '../../components/Donut'

// Panels shared by the Discovery and Executive Overview screens. Both are
// arrangements of the same derivations, so the widgets live here once rather
// than being copied per screen.
const nf = new Intl.NumberFormat()

const SEV_LABEL = { 4: 'Critical', 3: 'High', 2: 'Medium', 1: 'Low', 0: 'Unknown' }
const SEV_CHIP = {
  4: 'bg-red-50 text-red-700 ring-red-200',
  3: 'bg-orange-50 text-orange-700 ring-orange-200',
  2: 'bg-amber-50 text-amber-700 ring-amber-200',
  1: 'bg-sky-50 text-sky-700 ring-sky-200',
  0: 'bg-slate-50 text-slate-600 ring-slate-200',
}
// Governed slices take the cool end, ungoverned the warm end, so the donut
// reads correctly before the legend is consulted.
export const SLICE_COLOR = {
  inventory: '#10b981', gateway: '#10b981', mcp: '#0ea5e9',
  external: '#f59e0b', shadow: '#ef4444', browser: '#ef4444',
}

/* -------------------------------- KPI band -------------------------------- */

// Which stored metric backs each tile's movement, and which way is better —
// so a fall in exposures reads green and a fall in coverage reads red.
const DELTA = {
  coverage: { key: 'coveragePct', unit: 'pp', better: 'up' },
  ungoverned: { key: 'ungovernedPct', unit: 'pp', better: 'down' },
  incidents: { key: 'incidents', unit: 'n', better: 'down' },
  people: { key: 'people', unit: 'n', better: 'down' },
  critical: { key: 'critical', unit: 'n', better: 'down' },
}

function Delta({ history, which }) {
  if (!history?.latest || !history?.baseline) return null
  const spec = DELTA[which]
  const d = deltaOf(history.latest, history.baseline, spec.key, spec.better)
  if (!d) return null
  const since = history.sinceLabel
  if (d.change === 0) {
    return <span className="text-[11px] text-slate-400">No change {since}</span>
  }
  const mag = spec.unit === 'pp' ? `${Math.abs(Math.round(d.change * 10) / 10)}pp` : nf.format(Math.abs(d.change))
  return (
    <span className={`text-[11px] font-semibold ${d.improved ? 'text-emerald-600' : 'text-red-600'}`}>
      {d.change > 0 ? '↑' : '↓'} {mag} <span className="font-normal text-slate-400">{since}</span>
    </span>
  )
}

// `history` carries the stored baseline when one exists. Without it the tiles
// say why there is no movement rather than showing a fabricated delta.
export function KpiBand({ coverage, totals, unit, exp, showBaselineGap = false, history = null }) {
  const hasBaseline = Boolean(history?.latest && history?.baseline)
  const noBaseline = showBaselineGap && !hasBaseline
    ? (history?.recorded ? 'First reading recorded — movement shows from the next one' : 'No prior reading stored yet')
    : null
  const d = (which) => (hasBaseline ? <Delta history={history} which={which} /> : null)
  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <StatCard label="Coverage confidence"
        value={coverage.pct != null ? `${coverage.pct}%` : null}
        share={coverage.pct}
        tone={coverage.pct == null ? undefined : coverage.pct >= 80 ? 'ok' : coverage.pct >= 50 ? 'warn' : 'bad'}
        sub={coverage.pct != null
          ? `mean of ${coverage.measured} measurable surface${coverage.measured === 1 ? '' : 's'} of ${coverage.total}`
          : 'needs an estate size — no API supplies fleet or licence counts'}
        hint="Observed ÷ estate size, averaged across surfaces. The denominator is entered on the Coverage Confidence dashboard."
        delta={d('coverage')}
        gap={coverage.pct == null ? 'Set the estate size to measure this' : noBaseline} />

      <StatCard label="Ungoverned AI activity"
        value={totals && totals.total ? `${totals.ungovernedPct.toFixed(totals.ungovernedPct < 10 ? 1 : 0)}%` : null}
        share={totals?.ungovernedPct}
        tone={!totals ? undefined : totals.ungovernedPct > 30 ? 'bad' : totals.ungovernedPct > 10 ? 'warn' : 'ok'}
        sub={totals ? `${nf.format(totals.ungoverned)} of ${nf.format(totals.total)} ${unit === 'applications' ? 'apps' : 'interactions'}` : 'no governance feed answered'}
        hint={GOVERNANCE_UNITS[unit].blurb}
        delta={d('ungoverned')}
        gap={noBaseline} />

      <StatCard label="Data exposure incidents"
        value={exp ? nf.format(exp.incidents) : null}
        tone={!exp ? undefined : exp.criticalOrHigh ? 'bad' : exp.incidents ? 'warn' : 'ok'}
        sub={exp ? `${nf.format(exp.criticalOrHigh)} critical or high across three violation feeds` : 'violation feeds not read'}
        delta={d('incidents')}
        gap={noBaseline} />

      <StatCard label="People exposed"
        value={exp ? nf.format(exp.people) : null}
        tone={!exp ? undefined : exp.people ? 'warn' : 'ok'}
        sub={exp ? 'distinct identities named on a violation' : 'violation feeds not read'}
        delta={d('people')}
        gap={noBaseline} />

      <StatCard label="Critical findings"
        value={exp ? nf.format(exp.critical) : null}
        tone={!exp ? undefined : exp.critical ? 'bad' : 'ok'}
        sub={exp ? 'severity Critical only' : 'violation feeds not read'}
        delta={d('critical')}
        gap={noBaseline} />
    </div>
  )
}

/* ------------------------------- exposures ------------------------------- */

export function ExposurePanel({ exposures }) {
  return (
    <Panel title="Where AI is reaching sensitive data" sub="Blast radius, not incident count.">
      {!exposures ? (
        <div className="py-8 text-center text-sm text-slate-400">Violation feeds not read.</div>
      ) : exposures.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-400">No violations in the loaded window.</div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {exposures.map((e) => (
            <div key={e.label} className="rounded-lg border border-slate-200 px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 flex-1 text-xs font-medium text-slate-800">{e.label}</span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${SEV_CHIP[e.worst]}`}>{SEV_LABEL[e.worst]}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  {e.people ? `${nf.format(e.people)} ${e.people === 1 ? 'person' : 'people'}` : 'no identity on the rows'}
                </span>
                {e.roles.map((r) => (
                  <span key={r} className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">{r}</span>
                ))}
                <span className="text-[10px] text-slate-400">{nf.format(e.count)} event{e.count === 1 ? '' : 's'}</span>
              </div>
            </div>
          ))}
          <p className="mt-0.5 text-[10px] text-amber-700">
            Grouped by policy name. Tags are directory roles — no feed in the catalog carries a department.
          </p>
        </div>
      )}
    </Panel>
  )
}

/* ------------------------------- governance ------------------------------- */

export function GovernancePanel({ split, totals, unit, setUnit }) {
  const slices = (split?.slices || [])
    .filter((s) => (s.value || 0) > 0)
    .map((s) => ({ key: s.key, label: s.label, value: s.value, color: SLICE_COLOR[s.key] || '#64748b' }))

  return (
    <Panel title="Governed vs ungoverned" sub={GOVERNANCE_UNITS[unit].blurb}
      right={setUnit && (
        <div className="flex rounded-lg bg-slate-100 p-0.5">
          {Object.entries(GOVERNANCE_UNITS).map(([id, u]) => (
            <button key={id} onClick={() => setUnit(id)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${unit === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {u.label}
            </button>
          ))}
        </div>
      )}>
      {!split || !totals?.total ? (
        <div className="py-8 text-center text-sm text-slate-400">No governance feed answered.</div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-4">
            <Donut slices={slices} size={168} thickness={22}
              centerValue={`${totals.ungovernedPct.toFixed(totals.ungovernedPct < 10 ? 1 : 0)}%`}
              centerLabel="ungoverned" />
            <div className="flex min-w-0 flex-col gap-1.5">
              {split.slices.map((s) => (
                <div key={s.key} className="flex items-center gap-2" title={s.source}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SLICE_COLOR[s.key] || '#64748b' }} />
                  <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">{s.label}</span>
                  <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-700">
                    {nf.format(s.value || 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {GOVERNANCE_UNITS[unit].caveat && (
            <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-900">{GOVERNANCE_UNITS[unit].caveat}</p>
          )}
        </>
      )}
    </Panel>
  )
}

/* ---------------------------- ungoverned apps ---------------------------- */

export function UngovernedPanel({ ungoverned, apps }) {
  return (
    <Panel title="Top ungoverned apps" sub="Ranked by people reached, by the Shadow vs Governed tier rule.">
      {!ungoverned ? (
        <div className="py-8 text-center text-sm text-slate-400">App inventory not read.</div>
      ) : ungoverned.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-400">Every observed app is governed.</div>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {ungoverned.map((a, i) => (
            <Link key={a.name} to={`/beta/ai-discovery/${encodeURIComponent(a.name)}`}
              className="group flex items-center gap-2.5 rounded-lg px-1 py-0.5 hover:bg-slate-50">
              <span className="w-3 shrink-0 text-[11px] tabular-nums text-slate-400">{i + 1}</span>
              <AppIcon name={a.name} domain={apps.find((x) => x.name === a.name)?.domain} className="h-7 w-7 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-slate-800 group-hover:text-indigo-700">{a.name}</span>
                  <span className={`shrink-0 rounded px-1 py-px text-[9px] font-semibold ring-1 ${a.hasGrant ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-slate-50 text-slate-500 ring-slate-200'}`}>
                    {a.hasGrant ? 'OAuth grant' : 'Web access'}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-red-500" style={{ width: `${(a.users / (ungoverned[0].users || 1)) * 100}%` }} />
                </div>
              </div>
              <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-slate-600">{nf.format(a.users)} <span className="text-slate-400">users</span></span>
            </Link>
          ))}
          <p className="mt-0.5 text-[10px] text-amber-700">
            The design shows OAuth scopes here. No feed carries a scope, so the chip states the surface instead.
          </p>
        </div>
      )}
    </Panel>
  )
}

/* ------------------------------- work queue ------------------------------- */

export function ActionsPanel({ actions }) {
  return (
    <Panel title="What to do first" sub="Open findings by severity, with whether a close action actually exists."
      right={<Link to="/beta/remediation" className="text-xs font-semibold text-indigo-600 hover:underline">Remediation Center →</Link>}>
      {!actions ? (
        <div className="py-8 text-center text-sm text-slate-400">Nothing derivable from the loaded feeds.</div>
      ) : actions.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-400">Queue is clear.</div>
      ) : (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {actions.map((a, i) => (
            <div key={a.key} className="flex flex-col rounded-lg border border-slate-200 p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">{a.title}</span>
              </div>
              <p className="mt-1.5 flex-1 text-[11px] leading-relaxed text-slate-500">{a.detail}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">Impact {a.severity}</span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${a.effort.label === 'Blocked' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}
                  title={a.effort.note}>Effort {a.effort.label}</span>
              </div>
              {(a.app || a.user) && <div className="mt-1.5 truncate text-[10px] text-slate-400">{a.app || a.user}</div>}
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}

/* ------------------------------ coverage CTA ------------------------------ */

export function CoverageCta({ needsDenominator, weakest }) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl bg-indigo-600 p-5 text-white shadow-sm">
      <div>
        <div className="text-sm font-semibold">Increase your coverage</div>
        <p className="mt-1.5 text-xs leading-relaxed text-indigo-100">
          {needsDenominator
            ? 'Coverage has no denominator yet. Enter the fleet size and licensed-user count and every surface gets a real percentage.'
            : weakest
              ? `${weakest.label} is the weakest surface — ${weakest.detail || 'no signal from it yet'}. Closing it moves every number on this page.`
              : 'Every surface is reporting. Coverage is measured against the estate size you entered.'}
        </p>
      </div>
      <Link to="/insights/coverage-confidence/dashboard"
        className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
        {needsDenominator ? 'Set estate size' : 'Open coverage dashboard'}
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </Link>
    </div>
  )
}

/* ----------------------------- posture score ----------------------------- */

// The composite, with its formula printed the way the per-app score prints
// its own — and labelled an upper bound when any deduction could not be
// measured, because an unread feed is not the same as nothing wrong.
export function PostureCard({ posture }) {
  if (!posture) {
    return (
      <Panel title="Overall posture score" sub="A composite of governance, exposure and hygiene.">
        <div className="py-8 text-center text-sm text-slate-400">No input feed answered — nothing to score.</div>
      </Panel>
    )
  }
  const tone = posture.score >= 80 ? 'text-emerald-600' : posture.score >= 60 ? 'text-amber-600' : 'text-red-600'
  return (
    <Panel title="Overall posture score"
      sub={posture.upperBound
        ? `${posture.unmeasured} deduction${posture.unmeasured === 1 ? '' : 's'} could not be measured — this is an upper bound`
        : 'Every deduction measured'}>
      <div className="mt-3 flex items-center gap-4">
        <div className="flex items-baseline gap-1">
          <span className={`text-4xl font-semibold tabular-nums ${tone}`}>{posture.score}</span>
          <span className="text-sm text-slate-400">/100</span>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-sm font-bold ring-1 ${posture.score >= 80 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : posture.score >= 60 ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-red-50 text-red-700 ring-red-200'}`}>
          {posture.grade}
        </span>
      </div>

      <div className="mt-3 flex flex-col gap-1 border-t border-slate-100 pt-2">
        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">100 minus</div>
        {posture.parts.map((p) => (
          <div key={p.label} className="flex items-baseline gap-2 text-[11px]">
            <span className="min-w-0 flex-1 text-slate-600">{p.label}</span>
            {p.points == null ? (
              <span className="shrink-0 text-amber-700">not measurable</span>
            ) : (
              <span className={`shrink-0 tabular-nums font-semibold ${p.points ? 'text-red-600' : 'text-slate-300'}`}>−{p.points}</span>
            )}
            <span className="w-8 shrink-0 text-right text-slate-300">/{p.max}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
