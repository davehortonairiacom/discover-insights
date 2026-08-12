// Generates docs/insights-beta-methodology.md from src/lib/provenance.js.
//
// The document is generated, never hand-edited, for one reason: the same model
// renders the ⓘ tooltips in the app. If the document were written separately it
// would start drifting from the interface the first time a panel changed, and a
// methodology that disagrees with the screen is worse than none.
//
//   npm run docs:methodology
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PROVENANCE } from '../src/lib/provenance.js'
import { FEEDS, feedById } from '../src/lib/feeds.js'
import { BETA, PERSONAS, betaById } from '../src/lib/insightsBeta.js'

const INDEX_ID = 'beta-index'
const INDEX_NAME = 'Insights Beta index (/beta)'
const nameOf = (id) => (id === INDEX_ID ? INDEX_NAME : betaById(id)?.name || id)

const here = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(here, '../docs/insights-beta-methodology.md')

const VERIFIED_NOTE = {
  live: 'confirmed against a live tenant; the field names below are the response’s own',
  documented: 'the endpoint is documented but the response has not been confirmed, so field names are inferred and read defensively',
}
const verifiedLabel = (f) => {
  if (!f) return '**unknown feed**'
  if (f.verified === 'live') return '`live`'
  if (f.verified === 'documented') return '`documented`'
  return '`no endpoint`'
}

const code = (s) => `\`${s}\``
const list = (arr, fn) => arr.map(fn).join('\n')

/* ------------------------------ front matter ------------------------------ */

const header = () => `# Insights Beta — data methodology

Every number on the Insights Beta dashboards, and exactly where it comes from.

This file is **generated** from \`src/lib/provenance.js\` by \`scripts/generate-methodology.mjs\`.
Do not edit it by hand — run \`npm run docs:methodology\` instead. The same model renders the
ⓘ tooltips beside each panel in the app, so the screen and this document cannot disagree.

## How to read this

**Feed verification.** A feed marked \`live\` has been confirmed against a real tenant, so the
field names quoted here are the response's own. A feed marked \`documented\` has an endpoint in
Airia's spec but no confirmed response — its field names are inferred and read defensively in
code (several possible keys are tried in order). Treat any number resting on a \`documented\`
feed as provisional.

**Page vs population.** Discovery fetches **one page per feed**. Where the server reports a
total (\`totalCount\`, \`pagination.totalItems\`, or a server-side aggregate) that total is used
and the number is a population. Where it does not, a count is a **floor** derived from the rows
on hand, and is labelled as such. This distinction is the single most common way to misread
these dashboards.

**Cross-feed joins are match rules, not keys.** This is the important one. Airia's feeds share
almost no identifiers: the browser extension reports an application *name*, the endpoint agent
reports its own app *name*, OAuth grants report a third name, and the violation feeds carry no
app field at all. So combining them is never a key lookup — it is a rule that can be wrong in
both directions. Each join below states its rule. The three used are:

| Rule | What it does | How it fails |
|---|---|---|
| exact equality | string equality on a shared value (usually an email) | a case or domain difference drops the match |
| normalised substring | lowercase, strip non-alphanumerics, then substring either way | \`Claude\` matches \`claude-code-mcp\`; short names over-match |
| whole-row string search | searches every string value on the row for the app name or domain | a name mentioned in unrelated free text produces a false positive |

**Local-only inputs.** Some controls have no API behind them. The sanction register, remediation
statuses and per-app overrides are stored in this browser only. Where a number depends on one,
it is flagged — it is a local annotation, not tenant state.
`

/* ------------------------------ feed inventory ----------------------------- */

const feedInventory = () => {
  const used = [...new Set(Object.values(PROVENANCE)
    .flatMap((d) => d.components.flatMap((c) => (c.reads || []).map((r) => r.feed))))].sort()

  const rows = used.map((id) => {
    const f = feedById(id)
    const where = Object.entries(PROVENANCE)
      .filter(([, d]) => d.components.some((c) => (c.reads || []).some((r) => r.feed === id)))
      .map(([bid]) => nameOf(bid))
    return `| ${code(id)} | ${f ? f.name : '—'} | ${f?.path ? code(`${f.method || 'GET'} ${f.path}`) : '—'} | ${verifiedLabel(f)} | ${where.length} |`
  })

  return `## Feeds the Insights Beta reads

${used.length} of the catalog's ${FEEDS.length} feeds are read by at least one beta dashboard.

| Feed id | Name | Endpoint | Verified | Dashboards |
|---|---|---|---|---|
${rows.join('\n')}
`
}

/* -------------------------------- components ------------------------------- */

const componentBlock = (c) => {
  const out = [`#### ${c.name}`]
  if (c.what) out.push('', c.what)

  if (c.reads?.length) {
    out.push('', '**Reads**', '')
    out.push(...c.reads.map((r) => {
      const f = feedById(r.feed)
      const fields = r.fields?.length ? r.fields.map(code).join(', ') : '_whole row_'
      const bits = [`- ${code(r.feed)} ${verifiedLabel(f)} — ${fields}`]
      if (r.note) bits.push(`  <br/>${r.note}`)
      return bits.join('\n')
    }))
  }

  if (c.sources?.length) {
    out.push('', '**Reads — no API call**', '')
    out.push(...c.sources.map((x) => {
      const fields = x.fields?.length ? x.fields.map(code).join(', ') : '—'
      return `- ${code(x.path)} (in repo) — ${fields}${x.note ? `\n  <br/>${x.note}` : ''}`
    }))
  }

  if (c.derivation) out.push('', `**Rule.** ${c.derivation}`)

  if (c.joins?.length) {
    out.push('', '**Cross-feed joins**', '')
    out.push(...c.joins.map((j) => `- ${code(j.left)} ↔ ${code(j.right)} — **${j.how}**${j.why ? `. ${j.why}` : ''}`))
  }

  if (c.extra?.length) {
    out.push('', '**Off-catalog endpoint**', '')
    out.push(...c.extra.map((e) => `- ${code(e.url)}${e.supplies ? ` — ${e.supplies}` : ''}`))
  }

  if (c.local?.length) {
    out.push('', '**Not from a feed**', '')
    out.push(...c.local.map((l) => `- ${l}`))
  }

  if (c.caveats?.length) {
    out.push('', '**Read with care**', '')
    out.push(...c.caveats.map((x) => `- ${x}`))
  }

  return out.join('\n')
}

// The index is not a catalog entry, so it is rendered on its own terms.
const indexBlock = () => {
  const doc = PROVENANCE[INDEX_ID]
  if (!doc) return ''
  const feeds = [...new Set(doc.components.flatMap((c) => (c.reads || []).map((r) => r.feed)))]
  return `### ${INDEX_NAME}

- **Route:** ${code('/beta')}
- **Feeds:** ${feeds.map(code).join(', ') || '— none; this page reads the catalog, not a tenant'}
- **Components documented:** ${doc.components.length}
${doc.note ? `\n${doc.note}\n` : ''}
${doc.components.map(componentBlock).join('\n\n')}
`
}

const dashboardBlock = (bid) => {
  const doc = PROVENANCE[bid]
  const entry = betaById(bid)
  const persona = PERSONAS.find((p) => p.id === entry?.persona)
  const feeds = [...new Set(doc.components.flatMap((c) => (c.reads || []).map((r) => r.feed)))]
  const joins = doc.components.reduce((n, c) => n + (c.joins?.length || 0), 0)

  const gaps = (entry?.widgets || []).filter((w) => w.status !== 'live')
  const gapTable = gaps.length
    ? `\n**Declared gaps and partials on this dashboard**\n\n| Their widget | Status | Why |\n|---|---|---|\n${
      gaps.map((w) => `| ${w.reco} | \`${w.status}\` | ${w.airia} |`).join('\n')}\n`
    : ''

  return `### ${entry?.name || bid}

${entry?.headline || ''}

- **Persona:** ${persona?.name || '—'}
- **Modelled on:** ${entry?.source || '—'}
- **Route:** ${code(`/beta/${bid}`)}
- **Feeds:** ${feeds.map(code).join(', ') || '—'}
- **Components documented:** ${doc.components.length} · **cross-feed joins:** ${joins}
${doc.note ? `\n${doc.note}\n` : ''}
${doc.components.map(componentBlock).join('\n\n')}
${gapTable}`
}

/* --------------------------------- joins ---------------------------------- */

// Every cross-feed join in one place. This is the pan-feed view: what has to be
// true across feeds for the dashboards to be correct.
const joinAppendix = () => {
  const rows = []
  for (const [bid, doc] of Object.entries(PROVENANCE)) {
    for (const c of doc.components) {
      for (const j of c.joins || []) {
        rows.push(`| ${code(j.left)} | ${code(j.right)} | ${j.how} | ${nameOf(bid)} → ${c.name} |`)
      }
    }
  }
  const byRule = rows.reduce((m, r) => {
    const rule = r.split('|')[3].trim()
    m[rule] = (m[rule] || 0) + 1
    return m
  }, {})

  return `## Appendix A — every cross-feed join

${rows.length} joins across the nine dashboards. None of them is a key lookup; each is a match
rule over values two feeds happen to express similarly.

${Object.entries(byRule).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- **${k}** — ${v}`).join('\n')}

| Left | Right | Rule | Used by |
|---|---|---|---|
${rows.join('\n')}
`
}

/* --------------------------------- absent --------------------------------- */

const absentAppendix = () => `## Appendix B — fields that exist in no feed

These are not oversights in the rebuild; nothing in the catalog supplies them, so any widget
needing one is a declared gap rather than an approximation.

| Field | Consequence |
|---|---|
| department / org-unit / cost-centre | No departmental cut of adoption, risk or spend is possible. The finest honest grouping is the identity, or the ${code('roles')} array on ${code('/v1/Users')}. |
| MFA state | No "accounts without MFA" widget. It lives in Keycloak admin, which no captured feed exposes. |
| compliance-framework mapping (CIS / HIPAA / SOC 2) | No pass-rate by framework. The nearest signal is constraint rules against the three violation feeds. |
| per-app sanction / authorization state | No "IT Approved / To Review / Sanctioned" column. A local register stands in, and it has no history. |
| per-app SSO enablement | ${code('/v1/ExternalIdentityProvider')} is tenant-level only. |
| IP address, latitude, longitude | No per-user geography and no map. ${code('gateway-monitoring.countryCode')} is the only geographic field in the catalog, and it describes gateway traffic rather than browser users. |
| OAuth scope strings | ${code('cloud-ai-platform')} carries ${code('operation')}, not a scope, so "reads mail / files" cannot be shown. Grant-vs-browser is used instead. |
| any prior-period baseline | No feed stores yesterday's numbers. Run-over-run movement is kept locally by the posture-history store; the seven ${code('cost-*')} rollups are 30-day aggregates with no per-row timestamp and cannot be trended at all. |
`

/* ---------------------------------- main ---------------------------------- */

const ids = BETA.map((b) => b.id).filter((id) => PROVENANCE[id])
const missing = BETA.map((b) => b.id).filter((id) => !PROVENANCE[id])
const orphans = Object.keys(PROVENANCE).filter((id) => id !== INDEX_ID && !BETA.some((b) => b.id === id))

const doc = [
  header(),
  feedInventory(),
  '## The dashboards\n',
  [indexBlock(), ...ids.map(dashboardBlock)].filter(Boolean).join('\n\n---\n\n'),
  joinAppendix(),
  absentAppendix(),
].join('\n')

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, doc)

const allIds = [INDEX_ID, ...ids].filter((id) => PROVENANCE[id])
const components = allIds.reduce((n, id) => n + PROVENANCE[id].components.length, 0)
const joins = allIds.reduce((n, id) => n + PROVENANCE[id].components.reduce((m, c) => m + (c.joins?.length || 0), 0), 0)
console.log(`wrote ${OUT}`)
console.log(`  ${ids.length} dashboards + the index · ${components} components · ${joins} cross-feed joins`)
if (missing.length) console.warn(`  WARNING: no provenance for: ${missing.join(', ')}`)
if (orphans.length) console.warn(`  WARNING: provenance for unknown dashboard: ${orphans.join(', ')}`)
