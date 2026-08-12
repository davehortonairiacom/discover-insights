// Shared matching and field-reading helpers for the beta drill-in pages.
// The violation feeds are documented-not-confirmed, so rows are matched and
// read defensively rather than by trusting field names.

// Does a row from a feed with unconfirmed field names concern this subject?
// Scan the whole row for the name (word-bounded, so "Make" doesn't match
// "makes") or the domain/email. Conservative on purpose: a miss shows as a miss.
export function rowMentions(row, name, domain) {
  const s = JSON.stringify(row) || ''
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (name && new RegExp(`\\b${esc(name)}\\b`, 'i').test(s)) return true
  if (domain && s.toLowerCase().includes(String(domain).toLowerCase())) return true
  return false
}

export const whenOf = (row) => {
  for (const k of ['timestamp', 'createdAt', 'occurredAt', 'detectedAt', 'startTime']) if (row[k]) return row[k]
  const k = Object.keys(row).find((x) => /(^timestamp$|At$|date)/i.test(x) && !Number.isNaN(+new Date(row[x])))
  return k ? row[k] : null
}

// The three violation feed ids, and the one honest way to read them together.
//
// They are not three feeds. `violationFeed()` in the catalog builds all three
// from the same path with the same `violationItemTypeFlags: 7816` bitmask (7816
// = every type), and the catalog declares `sharesEndpointWith` to say so. So
// against a live tenant all three return the SAME rows, and concatenating them
// triples every count — incidents, criticals, per-user findings, queue items.
//
// Demo mode hides this, because the fixtures give each id its own rows. Any code
// that needs "all violations" must use this reader, which collapses identical
// rows by id (falling back to row identity), so the count is right whether the
// endpoint is shared or genuinely split later.
export const VIOLATION_FEED_IDS = ['dlp-violations', 'security-violations', 'responsible-ai-violations']

export function allViolationRows(results, rowsOf) {
  const seen = new Set()
  const out = []
  for (const id of VIOLATION_FEED_IDS) {
    for (const row of rowsOf(results[id])) {
      const key = row?.id != null ? `id:${row.id}` : `row:${JSON.stringify(row)}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(row)
    }
  }
  return out
}

// Can the violation counts be stated at all?
//
// The deduped set spans all three ids, so ONE surviving feed is not enough: the
// rows that came back would be counted and the buckets belonging to the failed
// feeds would print a confident `0`. Since the three ids are one endpoint, a
// partial answer is not a partial picture, it is an unknown one — so require
// every violation feed that was actually requested to have answered.
export function violationsAvailable(results, answered) {
  const asked = VIOLATION_FEED_IDS.filter((id) => results?.[id] != null)
  return asked.length > 0 && asked.every((id) => answered(results[id]))
}

// Which category is this violation? Because the three ids are one endpoint, the
// answer has to come from the row itself — labelling by "which id returned it"
// lists every finding three times under three different names on a live tenant.
// `null` means the row states no type, which is reported as such rather than
// guessed at.
export const kindOf = (row) => {
  const t = String(row?.violationType ?? row?.type ?? row?.kind ?? '').toLowerCase()
  if (/dlp|data.?loss|sensitive/.test(t)) return 'DLP'
  if (/secur|inject|jailbreak/.test(t)) return 'Security'
  if (/responsible|\brai\b|toxic|bias/.test(t)) return 'Responsible AI'
  return null
}

// Where a finding of each kind can be inspected. Same endpoint behind all three,
// but the feed pages carry the category's own framing.
export const FEED_FOR_KIND = {
  DLP: 'dlp-violations',
  Security: 'security-violations',
  'Responsible AI': 'responsible-ai-violations',
}

// The default the UI shows when a row states no severity of its own.
export const DEFAULT_SEV_FOR_KIND = { DLP: 'High', Security: 'High', 'Responsible AI': 'Medium' }

export const severityOf = (row) => {
  for (const k of ['severity', 'severityLevel', 'riskLevel', 'risk']) if (row[k] != null && row[k] !== '') return String(row[k])
  return null
}

export const summaryOf = (row) => {
  for (const k of ['policyName', 'ruleName', 'violationType', 'title', 'name', 'reason', 'description']) {
    if (typeof row[k] === 'string' && row[k].trim()) return row[k]
  }
  const v = Object.values(row).find((x) => typeof x === 'string' && x.trim().length > 3)
  return v || '—'
}

export const sevChip = (sev) => {
  const s = String(sev || '').toLowerCase()
  if (/critical|high/.test(s)) return 'bg-red-50 text-red-700 ring-red-200'
  if (/medium|moderate|warn/.test(s)) return 'bg-amber-50 text-amber-700 ring-amber-200'
  if (/low|info/.test(s)) return 'bg-sky-50 text-sky-700 ring-sky-200'
  return 'bg-slate-50 text-slate-600 ring-slate-200'
}

export const sevRank = (sev) => {
  const s = String(sev || '').toLowerCase()
  if (/critical/.test(s)) return 4
  if (/high/.test(s)) return 3
  if (/medium|moderate/.test(s)) return 2
  if (/low|info/.test(s)) return 1
  return 0
}

// Which user a violation row concerns. Same defensive stance as the other
// readers: known keys first, then any string value that looks like an email.
export const userOf = (row) => {
  for (const k of ['userEmail', 'userIdentifier', 'userName', 'email', 'user']) {
    if (typeof row[k] === 'string' && row[k].trim()) return row[k]
  }
  const v = Object.values(row).find((x) => typeof x === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))
  return v || null
}

// What kinds of data a DLP row detected. The live feed's field name is
// unconfirmed, so several candidates are tried; a row that names none reads
// as "Unclassified" rather than being silently dropped.
export const dataTypesOf = (row) => {
  for (const k of ['dataTypes', 'dataType', 'detectedEntities', 'entities', 'infoTypes', 'classifications']) {
    const v = row[k]
    if (Array.isArray(v) && v.length) return v.map(String)
    if (typeof v === 'string' && v.trim()) return v.split(',').map((s) => s.trim()).filter(Boolean)
  }
  return []
}

// What happened to the flagged traffic — blocked, redacted, or just alerted.
export const outcomeOf = (row) => {
  for (const k of ['action', 'actionTaken', 'outcome', 'disposition', 'enforcementAction']) {
    if (typeof row[k] === 'string' && row[k].trim()) return row[k]
  }
  return null
}
