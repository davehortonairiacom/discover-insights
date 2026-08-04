import { airiaFetch, pick } from './airia'

// Code-side finding counts. There is no global rollup — /v1/CodeScanner only
// exposes statistics per execution — so this walks repos → latest scan run →
// its statistics map. The 200 schema is a bare { [findingType]: count } object
// (additionalProperties: integer), e.g. { Secret: 4, McpServer: 9, ... }.
// Bounded: two calls per enabled repo.
export async function loadCodeScanStats(repos, { signal } = {}) {
  const out = { repos: [], totals: {}, failed: [] }
  await Promise.all((repos || []).filter((r) => r.isEnabled !== false).map(async (repo) => {
    try {
      const runs = await airiaFetch(`/v1/CodeScanner/repositories/${repo.id}/executions`, {
        query: { PageNumber: 1, PageSize: 1, SortBy: 'createdAt', SortDirection: 'DESC' }, signal,
      })
      const latest = pick(runs, 'items')[0]
      if (!latest?.id) { out.failed.push({ repo: repo.name, why: 'no scan runs' }); return }
      const stats = await airiaFetch(`/v1/CodeScanner/executions/${latest.id}/statistics`, { signal })
      if (!stats || typeof stats !== 'object' || Array.isArray(stats)) {
        out.failed.push({ repo: repo.name, why: 'unexpected statistics shape' }); return
      }
      out.repos.push({ repo: repo.name, lastScanAt: repo.lastScanAt, stats })
      for (const [k, v] of Object.entries(stats)) if (typeof v === 'number') out.totals[k] = (out.totals[k] || 0) + v
    } catch (e) {
      if (e.name !== 'AbortError') out.failed.push({ repo: repo.name, why: e.message })
    }
  }))
  return out
}
