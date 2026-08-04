import { Link } from 'react-router-dom'
import Kpi from '../../components/Kpi'
import DashShell, { Panel, GapNote, Bar } from '../../components/DashShell'
import { useDashboardFeeds, rowsOf, daysSince } from '../../lib/useDashboardFeeds'
import { loadCodeScanStats } from '../../lib/codescan'
import { airiaFetch, pick } from '../../lib/airia'

const nf = new Intl.NumberFormat()
const FEEDS = ['endpoint']

// 05 · AI Credential Exposure Register — plaintext keys on workstations plus
// Secret findings in repositories, in one register.
export default function CredentialRegisterDashboard() {
  const hook = useDashboardFeeds(FEEDS, {
    extra: async (signal) => {
      const repos = pick(await airiaFetch('/v1/CodeScanner/repositories', { query: { pageNumber: 1, pageSize: 50 }, signal }), 'items')
      return { repos, stats: await loadCodeScanStats(repos, { signal }) }
    },
  })
  const { results, extras } = hook

  const devices = rowsOf(results['endpoint'])
  const holders = devices.filter((d) => (d.plaintextSecretCount || 0) > 0)
    .sort((a, b) => (b.plaintextSecretCount || 0) - (a.plaintextSecretCount || 0))
  const onDevices = holders.reduce((n, d) => n + (d.plaintextSecretCount || 0), 0)
  const unpoliced = holders.filter((d) => !/enforce/i.test(String(d.policyMode || '')))
  const unpolicedKeys = unpoliced.reduce((n, d) => n + (d.plaintextSecretCount || 0), 0)
  const maxKeys = holders[0]?.plaintextSecretCount || 1

  const codeRepos = (extras?.stats?.repos || [])
    .map((r) => ({ ...r, n: r.stats.Secret || 0 }))
    .sort((a, b) => b.n - a.n)
  // No repo produced statistics => the code side is UNKNOWN, not zero. The two
  // are different claims and only one of them is true.
  const inCode = codeRepos.length ? codeRepos.reduce((n, r) => n + r.n, 0) : null
  const staleScans = codeRepos.filter((r) => daysSince(r.lastScanAt) > 30)
  const oldestScanDays = codeRepos.length ? Math.max(...codeRepos.map((r) => daysSince(r.lastScanAt) ?? 0)) : null

  const total = inCode != null ? onDevices + inCode : null

  return (
    <DashShell insightId="credential-register" hook={hook}
      title="AI credential exposure register"
      subtitle="Every exposed AI key in one register — plaintext keys on workstations and secrets in repositories.">

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Exposed keys" value={total != null ? nf.format(total) : nf.format(onDevices) + '+'}
          sub={inCode != null ? `${onDevices} on workstations + ${inCode} in code` : `${onDevices} on workstations · code side unavailable`}
          tone="bad" hint="The burn-down target — this number should go to zero" />
        <Kpi label="Devices holding keys" value={results['endpoint'] ? nf.format(holders.length) : '—'}
          sub={`of ${devices.length} devices reporting`} tone={holders.length ? 'warn' : 'ok'} />
        <Kpi label="Keys with no enforce policy" value={results['endpoint'] ? nf.format(unpolicedKeys) : '—'}
          sub={`on ${unpoliced.length} device${unpoliced.length === 1 ? '' : 's'} — no control applies`}
          tone={unpolicedKeys ? 'bad' : 'ok'} />
        <Kpi label="Repos with secrets" value={codeRepos.length ? nf.format(codeRepos.filter((r) => r.n > 0).length) : '—'}
          sub={codeRepos.length ? `of ${codeRepos.length} scanned` : 'statistics unavailable'} />
        <Kpi label="Scan freshness" value={oldestScanDays != null ? `${oldestScanDays}d` : '—'}
          sub="oldest last-scan age" tone={oldestScanDays > 30 ? 'bad' : oldestScanDays > 7 ? 'warn' : 'ok'}
          hint="Code-side counts are only as current as the last scan" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Workstation register" sub="Devices ranked by plaintext key count, with the control state alongside.">
          {holders.length === 0 ? <div className="py-8 text-center text-sm text-slate-400">No plaintext keys on any reporting device.</div> : (
            <div className="mt-3 space-y-2.5">
              {holders.map((d) => (
                <div key={d.deviceId}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{d.hostName} <span className="text-xs text-slate-400">· {d.userName || '—'}</span></span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-slate-500">
                      <span className="font-semibold text-slate-800">{d.plaintextSecretCount} keys</span>
                      {!/enforce/i.test(String(d.policyMode || '')) && <span className="rounded bg-red-50 px-1 py-0.5 text-[10px] font-medium text-red-600">no policy</span>}
                      {!d.mdmManaged && <span className="rounded bg-amber-50 px-1 py-0.5 text-[10px] font-medium text-amber-700">no MDM</span>}
                      {daysSince(d.lastSeen) > 7 && <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-500">unseen {daysSince(d.lastSeen)}d</span>}
                    </span>
                  </div>
                  <Bar value={d.plaintextSecretCount || 0} max={maxKeys} className="bg-red-400" />
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 text-[11px] text-slate-400">
            plaintextSecretCount from /v1/security/endpoints. Key locations sit in the device drill —{' '}
            <Link to="/feeds/endpoint" className="text-indigo-600 hover:underline">open the Endpoints feed</Link> and click a row.
          </div>
        </Panel>

        <Panel title="Repository register" sub="Secret findings from each repo's latest scan.">
          {!extras?.stats || codeRepos.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              {extras?.stats?.failed?.length ? `Statistics unavailable for ${extras.stats.failed.length} repo(s).` : 'No scan data.'}
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {codeRepos.map((r) => (
                <div key={r.repo}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm text-slate-700">{r.repo}</span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-slate-500">
                      <span className={r.n ? 'font-semibold text-slate-800' : ''}>{r.n} secrets</span>
                      {daysSince(r.lastScanAt) > 30 && <span className="rounded bg-amber-50 px-1 py-0.5 text-[10px] text-amber-700">scan {daysSince(r.lastScanAt)}d old</span>}
                    </span>
                  </div>
                  <Bar value={r.n} max={Math.max(...codeRepos.map((x) => x.n), 1)} className="bg-orange-400" />
                </div>
              ))}
            </div>
          )}
          {staleScans.length > 0 && (
            <GapNote>
              {staleScans.length} of {codeRepos.length} repos last scanned over 30 days ago — the code-side count is a snapshot from then, not today. Re-run scans before treating the total as current.
            </GapNote>
          )}
          <GapNote>
            Exposure <em>age</em> — “open since June” — needs finding fingerprints compared scan-over-scan
            (/v1/CodeScanner/executions/{'{id}'}/findings), which is not wired. This register shows the current stock, not its age.
          </GapNote>
        </Panel>
      </div>
    </DashShell>
  )
}
