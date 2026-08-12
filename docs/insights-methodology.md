# Insights — data methodology

Every number on the Insights dashboards, and exactly where it comes from.

This file is **generated** from `src/lib/provenance.js` by `scripts/generate-methodology.mjs`.
Do not edit it by hand — run `npm run docs:methodology` instead. The same model renders the
ⓘ tooltips beside each panel in the app, so the screen and this document cannot disagree.

## How to read this

**Feed verification.** A feed marked `live` has been confirmed against a real tenant, so the
field names quoted here are the response's own. A feed marked `documented` has an endpoint in
Airia's spec but no confirmed response — its field names are inferred and read defensively in
code (several possible keys are tried in order). Treat any number resting on a `documented`
feed as provisional.

**Page vs population.** Discovery fetches **one page per feed**. Where the server reports a
total (`totalCount`, `pagination.totalItems`, or a server-side aggregate) that total is used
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
| normalised substring | lowercase, strip non-alphanumerics, then substring either way | `Claude` matches `claude-code-mcp`; short names over-match |
| whole-row string search | searches every string value on the row for the app name or domain | a name mentioned in unrelated free text produces a false positive |

**Local-only inputs.** Some controls have no API behind them. The sanction register, remediation
statuses and per-app overrides are stored in this browser only. Where a number depends on one,
it is flagged — it is a local annotation, not tenant state.

## Feeds the Insights dashboards read

21 of the catalog's 51 feeds are read by at least one beta dashboard.

| Feed id | Name | Endpoint | Verified | Dashboards |
|---|---|---|---|---|
| `agent-constraint-enforcement` | Agent Constraint Enforcement | `GET /v1/Feed/agent-constraints` | `documented` | 2 |
| `browser-events` | Browser Events | `GET /v1/ShadowAiEvents` | `live` | 7 |
| `budget-evaluations` | Budget Evaluations | `GET /api/marketplace/v1/BudgetEvaluationFeed/by-evaluation` | `documented` | 2 |
| `budget-spend-chart` | Budget Spend Chart | `GET /api/marketplace/v1/BudgetEvaluationFeed/spend-chart` | `documented` | 1 |
| `cloud-ai-platform` | Cloud AI Platform | `GET /v1/spm/integrations/changes` | `live` | 5 |
| `constraint-rules` | Constraint Rules | `GET /v1/Constraint` | `documented` | 2 |
| `cost-agents` | Cost by Agent | `GET /metrics/api/v1/Insights/aggregated/agents` | `documented` | 4 |
| `cost-models` | Cost by Model | `GET /metrics/api/v1/Insights/aggregated/models` | `live` | 2 |
| `cost-tools` | Cost by Tool | `GET /metrics/api/v1/Insights/aggregated/tools` | `live` | 1 |
| `cost-users` | Cost by User | `GET /metrics/api/v1/Insights/aggregated/users` | `live` | 3 |
| `dlp-violations` | DLP Violations | `GET /v1/Feed/policy-violations` | `documented` | 6 |
| `endpoint-apps` | Endpoint Apps | `GET /v1/security/local-apps` | `live` | 3 |
| `gateway-monitoring` | Gateway Monitoring | `GET /v1/Feed/gateway/v2` | `live` | 4 |
| `inventory-agents` | Airia Agents | `GET /v1/AiAssets` | `live` | 2 |
| `inventory-external-agents` | External Agents | `GET /v1/AiAssets` | `live` | 3 |
| `mcp-request-log` | MCP Request Log | `GET /api/v1/RequestLog` | `live` | 1 |
| `mcp-tools` | MCP Tools | `GET /v1/Tools` | `live` | 3 |
| `responsible-ai-violations` | Responsible AI Violations | `GET /v1/Feed/policy-violations` | `documented` | 4 |
| `security-violations` | Security Violations | `GET /v1/Feed/policy-violations` | `documented` | 5 |
| `shadow-ai-top-apps` | Shadow AI Top Apps | `GET /v1/ShadowAiEvents/analytics/top-apps` | `live` | 6 |
| `users` | Users | `GET /v1/Users` | `live` | 8 |

## The dashboards

### Insights index (/insights)

- **Route:** `/insights`
- **Feeds:** `shadow-ai-top-apps`, `browser-events`, `users`, `cloud-ai-platform`, `dlp-violations`, `mcp-tools`, `cost-models`, `cost-users`
- **Components documented:** 6

Two different kinds of number share this page. The band at the top is self-description: it counts the widget statuses declared in src/lib/insightsBeta.js, so it changes only when someone edits that file. The persona tiles beneath it are live, and each re-derives its headline from the same feeds and by the same rule as the dashboard it links to.

#### Their widgets, rebuilt

How much of the competitor’s surface this rebuild covers.

**Reads — no API call**

- `src/lib/insightsBeta.js` (in repo) — `BETA[].widgets[].status`
  <br/>Hand-declared per widget: live (buildable), partial, or gap.

**Rule.** Every widget declared across the nine beta dashboards, bucketed by its status: buildable, partial, or gap. The ring centre is the buildable share. Clicking a slice filters the widget-by-widget mapping at the foot of the page.

**Not from a feed**

- Not from a feed at all. These are the statuses hand-declared in src/lib/insightsBeta.js — a claim about what Airia can supply, reviewed by a person, not measured from a tenant.

**Read with care**

- A status is only as current as the last time someone revisited the catalog. A feed gaining a field does not update this automatically.

#### Dashboards

How many beta dashboards exist, and how many rest entirely on live-verified feeds.

**Reads — no API call**

- `src/lib/insightsBeta.js` (in repo) — `BETA[].feeds`
  <br/>Which feeds each dashboard declares it reads.
- `src/lib/feeds.js` (in repo) — `FEEDS[].verified`
  <br/>Whether each endpoint’s response has been confirmed against a tenant.

**Rule.** Count of catalog entries, split by whether every feed the dashboard reads is marked `live` in the feed catalog.

**Not from a feed**

- Derived from the catalog’s own declarations, not from a tenant.

**Read with care**

- “All feeds live” means the endpoints have been confirmed to respond — not that this tenant returns rows for them.

#### Feeds behind them

The union of feeds the nine dashboards read, split by verification state.

**Reads — no API call**

- `src/lib/feeds.js` (in repo) — `FEEDS[].verified`
  <br/>Whether each endpoint’s response has been confirmed against a tenant.

**Rule.** Distinct feed ids across all beta dashboards, split into `live` versus `documented` using the feed catalog.

**Not from a feed**

- Read from the feed catalog rather than from a tenant.

**Read with care**

- `documented` means the endpoint exists in Airia’s spec but its response has never been confirmed, so any number resting on one is provisional.

#### Declared gaps

Widgets that no Airia feed can supply, per dashboard.

**Reads — no API call**

- `src/lib/insightsBeta.js` (in repo) — `BETA[].widgets[].status`
  <br/>Hand-declared per widget: live (buildable), partial, or gap.

**Rule.** Widgets with status `gap`, counted per dashboard and ranked. Clicking a bar filters the mapping below to that dashboard.

**Not from a feed**

- A declaration, not a measurement.

**Read with care**

- A gap records that nothing in the catalog supplies the widget — see Appendix B of the methodology document for the fields that exist nowhere.

#### Rebuild coverage by dashboard

Each dashboard’s composition of buildable, partial and gap widgets.

**Reads — no API call**

- `src/lib/insightsBeta.js` (in repo) — `BETA[].widgets[].status`
  <br/>Hand-declared per widget: live (buildable), partial, or gap.

**Rule.** Per dashboard, its widgets bucketed by status. Bar length encodes the widget total, so a screen carrying eleven widgets draws longer than one carrying four.

**Not from a feed**

- Catalog declarations only.

**Read with care**

- Bar length is widget count, which is a measure of how much was attempted rather than of how much matters.

#### Persona roll-up tiles

One live headline number per dashboard, grouped by the persona it serves.

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`, `uniqueUserCount`, `eventCount`
- `browser-events` `live` — `userEmail`, `sourceApplication`, `actionTaken`, `timestamp`
- `users` `live` — `email`, `isActive`
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`
- `dlp-violations` `documented` — `(whole row)`
- `mcp-tools` `live` — `routeThroughACC`
- `cost-models` `live` — `totalCost`
- `cost-users` `live` — `(server total)`

**Rule.** Each tile re-derives its number from the same feeds and by the same rule as the dashboard it links to — the governed share and the remediation queue reuse the shared primitives rather than re-implementing them, so a tile and its page cannot disagree.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `browser-events.sourceApplication` — **exact string equality**. Both are produced by the same extension, so the names do agree here.
- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.
- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.

**Not from a feed**

- The governed-share and remediation tiles read the browser-local sanction register and remediation statuses, so two people can see different numbers on the same tenant.

**Read with care**

- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.
- A tile shows an em-dash rather than a zero until the feed behind it answers — the two are different claims.


---

### AI App Discovery

Every AI application observed in the estate — who uses it, where it was seen, and what happened to its traffic. Click an app for its score, OWASP radar, MCP services, and findings.

- **Persona:** Security & Risk
- **Modelled on:** Reco · AI Discovery inventory
- **Route:** `/insights/ai-discovery`
- **Feeds:** `shadow-ai-top-apps`, `browser-events`, `cloud-ai-platform`, `inventory-agents`, `inventory-external-agents`, `endpoint-apps`, `dlp-violations`, `security-violations`, `users`, `gateway-monitoring`
- **Components documented:** 14 · **cross-feed joins:** 19

The inventory is a merge of three surfaces keyed on application *name*. Every app in it has Browser by construction, because the top-apps aggregation that seeds it is browser-derived — an app seen only by the endpoint agent cannot appear here at all.

#### AI apps discovered

How many distinct AI applications the estate is running.

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`, `uniqueUserCount`, `eventCount`
  <br/>Server-side aggregate; the row count is the headline.
- `browser-events` `live` — `timestamp`
  <br/>Earliest timestamp per app gives first-seen, which drives the sparkline and the “new this week” line.

**Rule.** Row count of the top-apps aggregation. The sparkline is the running total of first sightings per day; the sub-line counts apps first seen within 7 days, but only claims a surge when the loaded window is longer than a week and some of the population predates it.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `browser-events.sourceApplication` — **exact string equality**. Both are produced by the same extension, so the names do agree here.

**Read with care**

- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.
- First-seen can only be as old as the loaded event page, so an app older than the window reads as arriving at the window edge.

#### People seen using AI

Distinct identities the surfaces observed touching AI.

**Reads**

- `browser-events` `live` — `userEmail`, `timestamp`, `sourceApplication`, `actionTaken`
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`

**Rule.** Distinct userEmail on the loaded event page, unioned with the userIdentifier of AI-service grants.

**Cross-feed joins**

- `cloud-ai-platform.userIdentifier` ↔ `browser-events.userEmail` — **exact string equality**. Assumed to be an email. A GUID or UPN silently creates a second, phantom identity instead of merging.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- A page count, not a server distinct-user count — so it can read far below the per-app user totals beside it, which are server aggregates.
- `cloud-ai-platform` is a change log (`/v1/spm/integrations/changes`), so a row is a grant or scope *event*, not a currently-held token.

#### Browser events

Volume of AI activity the extension captured.

**Reads**

- `browser-events` `live` — `timestamp`
  <br/>Headline uses the server-reported total; the bars and the ± % use the loaded page.

**Rule.** Headline is the server total. The 14 bars are per-day counts from the page. The delta compares the last 7 day-buckets with the 7 before them, and reads “window too short to compare” when fewer than 4 buckets exist or the prior period is empty.

**Read with care**

- The headline uses the server-reported total, so it is a population rather than a page count.
- This card mixes scopes: the headline is a server total while the chart beside it is computed from the loaded page, so the trend is not the trend of the headline.

#### OAuth grants to AI

AI services holding a token into corporate data.

**Reads**

- `cloud-ai-platform` `live` — `isAIService`, `appName`

**Rule.** Headline counts distinct appName among AI-service rows; the ring counts rows split by isAIService.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.

**Read with care**

- `cloud-ai-platform` is a change log (`/v1/spm/integrations/changes`), so a row is a grant or scope *event*, not a currently-held token.
- Two units on one card: the headline is distinct app names, the ring is row counts.
- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.

#### Traffic actions

What the extension did with the traffic it saw.

**Reads**

- `browser-events` `live` — `actionTaken`

**Rule.** Rows counted per distinct actionTaken, null becoming “Unknown”. The ring centre is the page row count.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- The ring centre is deliberately the page count, so it disagrees with the server total on the Browser events card beside it.
- Only the top three actions appear in the legend; any fourth is in the ring but unlabelled.

#### Agents

Agents registered inside Airia against those discovered outside it.

**Reads**

- `inventory-agents` `live` — `(server total only)`
- `inventory-external-agents` `live` — `(server total only)`

**Rule.** Two server-reported totals from /v1/AiAssets split by assetsFilter. No row fields are read.

**Read with care**

- Unrelated to the browser-discovered inventory on the rest of the page — nothing joins AiAssets agents to observed apps.

#### Apps by discovery method

How much of the estate rests on a single sensor.

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`
- `endpoint-apps` `live` — `name`
- `cloud-ai-platform` `live` — `isAIService`, `appName`

**Rule.** Each app is bucketed into Browser only / +Endpoint / +OAuth / all three. Clicking a slice filters the inventory table.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.

**Read with care**

- This chart IS an artefact of two fuzzy joins: every normalised substring (lowercase, strip non-alphanumerics, then substring either way) miss inflates “Browser only”.
- There is no Endpoint-only or OAuth-only bucket, because Browser is assumed for every row by construction.

#### Apps by risk band

The estate scored by the same rule the per-app report prints.

**Reads**

- `browser-events` `live` — `sourceApplication`, `actionTaken`
  <br/>Blocked share of the loaded page.
- `dlp-violations` `documented` — `(whole row)`
- `security-violations` `documented` — `(whole row)`
- `cloud-ai-platform` `live` — `isAIService`
- `endpoint-apps` `live` — `securityScore`, `name`

**Rule.** 100 minus: blocked-traffic share (max 40), DLP violations 5 each (max 25), security violations 5 each (max 15), any OAuth grant (flat 10), endpoint grade (A 0 / B 5 / C 10 / else 20). Bands: Critical <40, High 40–59, Medium 60–79, Low 80+.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.
- `dlp-violations (whole row)` ↔ `app name or resolved domain` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds carry no application field at all, so the app is inferred from any string on the row.
- `security-violations (whole row)` ↔ `app name or resolved domain` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds carry no application field at all, so the app is inferred from any string on the row.
- `shadow-ai-top-apps.sourceApplication` ↔ `browser-events.sourceApplication` — **exact string equality**. Both are produced by the same extension, so the names do agree here.

**Read with care**

- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- KNOWN ISSUE: because DLP and Security are the same rows, a matching violation is deducted twice — once as DLP (−5) and once as Security (−5). Splitting them needs either a confirmed per-type bitmask or a type field on the row.
- A violation feed that errors contributes 0 points, which flatters the app, while the tooltip still reads “feed unavailable”.
- Blocked share is computed over the loaded page, not over the server-aggregated event count.
- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.

#### Top app categories

What kind of tools the estate is running.

**Reads**

- `endpoint-apps` `live` — `type`, `provider`, `name`

**Rule.** Category is endpoint type, falling back to provider, else “Uncategorised”. Top 6 buckets shown.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.

**Read with care**

- Every endpoint match miss lands in “Uncategorised”, so that bucket measures join failure as much as missing metadata. Airia carries no category of its own.
- Categories beyond the top 6 are dropped from the chart and from the available filter values.

#### Users by activity level

How concentrated AI use is across people.

**Reads**

- `browser-events` `live` — `userEmail`, `sourceApplication`
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`

**Rule.** Each identity is banded by distinct apps touched: High 11+, Medium 4–10, Low 1–3. Clicking a slice filters and switches to the Users tab.

**Cross-feed joins**

- `cloud-ai-platform.userIdentifier` ↔ `browser-events.userEmail` — **exact string equality**. Assumed to be an email. A GUID or UPN silently creates a second, phantom identity instead of merging.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- Apps-per-user is bounded by the loaded event page, so the bands are systematically low.
- Grant-only identities have zero apps and fall into Low.

#### Inventory — Apps tab

The merged app inventory, one row per observed application.

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`, `uniqueUserCount`, `eventCount`
- `browser-events` `live` — `sourceApplication`, `timestamp`, `actionTaken`, `domain`
- `endpoint-apps` `live` — `name`, `type`, `provider`, `securityScore`
- `cloud-ai-platform` `live` — `isAIService`, `appName`
- `dlp-violations` `documented` — `(whole row)`
- `security-violations` `documented` — `(whole row)`

**Rule.** One row per top-apps row, filtered by the active cross-filter and the search box, sorted by users desc.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `browser-events.sourceApplication` — **exact string equality**. Both are produced by the same extension, so the names do agree here.
- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.
- `app name` ↔ `browser-events.domain` — **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.

**Read with care**

- Per row, users and events are server aggregates while blocked, last-seen and the action chip are page-sample — different scopes in one row.
- The Action column is a substitute for a sanction state, because no discovered-app feed carries one.
- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.

#### Inventory — Users tab

Everyone the surfaces saw, and what each touches.

**Reads**

- `browser-events` `live` — `userEmail`, `sourceApplication`, `timestamp`, `actionTaken`, `domain`
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`, `appName`
- `users` `live` — `email`, `firstName`, `lastName`, `isActive`

**Rule.** Identities from events and AI grants, ordered by event count. App icons cap at 6 with a +N overflow.

**Cross-feed joins**

- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.
- `cloud-ai-platform.userIdentifier` ↔ `browser-events.userEmail` — **exact string equality**. Assumed to be an email. A GUID or UPN silently creates a second, phantom identity instead of merging.
- `app name` ↔ `browser-events.domain` — **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- A user outside the loaded directory page renders as a raw email with no name and no deactivated flag.

#### Gateway requests by country

Where gateway traffic originates.

**Reads**

- `gateway-monitoring` `live` — `countryCode`

**Rule.** Rows counted per country code, top 6.

**Read with care**

- This panel has no relationship to the inventory above it, and says so. It describes gateway traffic, not the browser users.
- Browser events carry no IP or geography, and no feed in the catalog has latitude or longitude — so per-user location cannot be shown and there is no map to draw.
- A page of the most recent 50 gateway requests, so it is “the last 50 calls”, not a country distribution.

#### OAuth-connected AI apps

The grant names themselves, deliberately unjoined.

**Reads**

- `cloud-ai-platform` `live` — `isAIService`, `appName`

**Rule.** One chip per distinct appName among AI-service rows.

**Read with care**

- These are the provider’s app names and may match no observed sourceApplication — shown raw so the mismatch is visible.
- `cloud-ai-platform` is a change log (`/v1/spm/integrations/changes`), so a row is a grant or scope *event*, not a currently-held token.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Per-app general score + OWASP LLM Top-10 radar | `partial` | Composite of blocked-traffic share, endpoint security score, matched DLP/security violations, and OAuth grants — deductions printed on the page; radar axes filled only where a feed observes the category |
| Per-app findings list with DLP logs | `partial` | DLP Violations (/v1/Feed/policy-violations) filtered client-side to rows mentioning the app or its domain, plus its blocked browser events |
| Revoke token / block app per user | `partial` | Recorded as local overrides with a clear button. Revoke maps to POST /v1/spm/integrations/records/{id}/revoke (documented, not wired); browser/endpoint block lists have no captured endpoint |
| Authorization workflow (IT Approved / To Review / Sanctioned) | `gap` | No sanction-state field on any discovered-app feed; nearest is the browser policy action, and the Browser Policy lists have no endpoint yet |
| Business SSO not enabled | `gap` | No per-app SSO signal; /v1/ExternalIdentityProvider is tenant-level only |


---

### Executive · AI Adoption

Top AI apps by user reach, agent population and the platforms hosting it, models in live traffic, and who is adopting fastest.

- **Persona:** Executives / Board
- **Modelled on:** Reco · Executive Dashboard, Discovery view
- **Route:** `/insights/exec-adoption`
- **Feeds:** `shadow-ai-top-apps`, `inventory-agents`, `inventory-external-agents`, `gateway-monitoring`, `cost-users`, `users`, `browser-events`, `cost-agents`
- **Components documented:** 9 · **cross-feed joins:** 5

The only dashboard with a genuine server-side daily series behind it. Everything else here is a 30-day rollup or a single page.

#### AI apps observed

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`

**Rule.** Row count of the top-apps page.

**Read with care**

- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.

#### AI agents

**Reads**

- `inventory-agents` `live` — `(server total)`
- `inventory-external-agents` `live` — `(server total)`

**Rule.** The two server totals summed; the sub-line prints them separately.

**Read with care**

- A failed feed reads as zero while the tile still renders — only both failing shows an em-dash.

#### Models in traffic

**Reads**

- `gateway-monitoring` `live` — `requestModel`

**Rule.** Distinct requestModel on the loaded page.

**Read with care**

- A page-window undercount, acknowledged in the tile hint: the sibling /v1/Feed/gateway/v2/models endpoint reports the full model list and is not called.

#### Active AI users, 30d

**Reads**

- `cost-users` `live` — `(server total)`
- `users` `live` — `(server total)`

**Rule.** Server-reported count of users with executions in the 30-day window, shown against directory size.

**Cross-feed joins**

- `cost-users (population)` ↔ `users (population)` — **no join — two populations printed as a ratio**. Nothing relates the two id spaces at the population level; the ratio is indicative only.

**Read with care**

- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.
- KNOWN ISSUE: the “(first page)” suffix on the directory denominator is inverted — it appears when the result is NOT a sample.

#### Top AI apps

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`, `uniqueUserCount`
- `users` `live` — `(server total)`
- `browser-events` `live` — `sourceApplication`, `domain`, `timestamp`

**Rule.** Top 10 apps by unique users; penetration is unique users over the directory total.

**Cross-feed joins**

- `app name` ↔ `browser-events.domain` — **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.
- `shadow-ai-top-apps.uniqueUserCount` ↔ `users (total)` — **no join — a ratio of two populations**. Extension-observed users and directory users are not the same universe, so the percentage can overstate real penetration.

**Read with care**

- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.

#### Agentic platforms

**Reads**

- `inventory-agents` `live` — `provider`
- `inventory-external-agents` `live` — `provider`

**Rule.** Both feeds concatenated and bucketed by provider, top 10. Shares are of the loaded rows, and the footer prints the population beside them.

**Cross-feed joins**

- `inventory-agents.provider` ↔ `inventory-external-agents.provider` — **exact string equality (case-sensitive, unnormalised)**. Grouping key is free text, so “OpenAI” and “openai” would split.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- Shares are of ≤100 concatenated rows, not of the population.

#### AI adoption over time

The one genuine daily series in the beta.

**Reads**

- `browser-events` `live` — `timestamp`
  <br/>Fallback only, when the server series is unavailable.

**Rule.** Prefers the server-side daily series. Falling back to browser-events, it plots a running index over the loaded page — a cumulative count of the page, not a daily rate.

**Off-catalog endpoint**

- `GET /v1/ShadowAiEvents/analytics/usage-over-time` — dataPoints[] with date, eventCount, uniqueUsers — a real per-day series, verified by probe. Off-catalog, so it has no verified flag or declared columns.

**Read with care**

- The fallback path is a single page and is labelled as “the honest window, not a history”.

#### Busiest agents, 30d

**Reads**

- `cost-agents` `documented` — `agentName`, `totalExecutions`, `successRate`

**Rule.** Top 8 by executions; a 0% success rate renders red.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- Discovery omits the ProjectId filter Airia’s own UI sends, so the tenant-wide call is unconfirmed.
- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.

#### Adoption by user

**Reads**

- `cost-users` `live` — `userId`, `totalExecutions`, `uniqueAgents`
- `users` `live` — `id`, `email`

**Rule.** Top 8 identities by executions in the 30-day rollup.

**Cross-feed joins**

- `cost-users.userId (GUID)` ↔ `users.id` — **exact string equality**. The cost rollups key on GUID only; the feed’s own note prescribes this join. Unresolved rows display a raw GUID.

**Read with care**

- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.
- The label degrades silently to a raw GUID when the directory page does not contain that user.
- No feed carries a department, so identity is the finest available cut.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| AI Adoption by Department | `gap` | No department field on users or cost rollups anywhere in the catalog; nearest join is per-user |


---

### Executive · Governance & Risk

Identity hygiene (former accounts, inactive admins), agents behaving badly, and the policy set against its violations.

- **Persona:** Security & Risk
- **Modelled on:** Reco · Executive Dashboard, Governance & Security view
- **Route:** `/insights/exec-governance`
- **Feeds:** `users`, `cost-agents`, `inventory-external-agents`, `constraint-rules`, `security-violations`, `dlp-violations`, `responsible-ai-violations`, `agent-constraint-enforcement`
- **Components documented:** 8 · **cross-feed joins:** 2

#### Former accounts

**Reads**

- `users` `live` — `isActive`

**Rule.** Directory rows with isActive strictly false.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- Airia sees its own directory, not downstream SaaS offboarding.

#### Inactive admins

**Reads**

- `users` `live` — `roles`, `lastLogin`

**Rule.** Admins whose last login is older than 30 days, or absent. Admin is decided by testing /admin/i against the serialised roles value.

**Cross-feed joins**

- `users.roles` ↔ `/admin/i` — **regex over JSON.stringify(roles)**. The roles shape is not guaranteed, so the test is over the whole serialised value — which would also match a role named “non-admin”.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- An unparseable lastLogin is bucketed as inactive.

#### Never logged in

**Reads**

- `users` `live` — `lastLogin`

**Rule.** Directory rows with no lastLogin.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- Overlaps “Inactive admins” — an admin who never logged in is counted in both.

#### High-risk agents

**Reads**

- `cost-agents` `documented` — `totalExecutions`, `successRate`

**Rule.** Agents with executions and a success rate of exactly 0. A missing success rate defaults to 100 and is excluded.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.
- The page is sorted by cost, so a failing-but-cheap agent outside the top 50 is invisible.

#### Ungoverned agents

**Reads**

- `inventory-external-agents` `live` — `(server total)`

**Rule.** Server total of ExternalAgent assets, on the catalog’s own definition that discovered-outside-Airia is not governed.

**Read with care**

- A definitional assumption rather than an observation, stated in the tile hint.

#### Inactive admins — list

**Reads**

- `users` `live` — `email`, `roles`, `lastLogin`

**Rule.** Same predicate as the KPI, top 8, with days-since-login on each row.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- /v1/Users carries no MFA field — that lives in Keycloak admin, which no captured feed exposes.

#### High-risk agents — list

**Reads**

- `cost-agents` `documented` — `agentName`, `totalExecutions`

**Rule.** The zero-success set ranked by executions, top 8.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- Permission scopes and owners are not in any list feed, so this scores behaviour instead.

#### Policy set vs violations

Rules enforced, beside what each violation feed returned.

**Reads**

- `constraint-rules` `documented` — `(row count)`
- `security-violations` `documented` — `(count / server total)`
- `dlp-violations` `documented` — `(count / server total)`
- `responsible-ai-violations` `documented` — `(count / server total)`
- `agent-constraint-enforcement` `documented` — `(count / server total)`

**Rule.** Five independent counts placed side by side. No arithmetic relates them.

**Cross-feed joins**

- `constraint-rules row` ↔ `a violation row` — **NO JOIN EXISTS**. Nothing keys a rule to the violation it produced, so this panel is a juxtaposition and not a pass-rate.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples. Here that means the three violation tiles will show the SAME number against a live tenant.
- constraint-rules is fetched at 50 rows with no total, so a larger rule set reads short.
- agent-constraint-enforcement returns `details` as a JSON string, which is never parsed.
- No compliance-framework mapping (CIS/HIPAA/SOC 2) exists in any feed.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Former Employees with Access | `partial` | Deactivated accounts still in /v1/Users — Airia sees its own directory, not downstream SaaS grants |
| Accounts without MFA | `gap` | /v1/Users carries no MFA field; that lives in Keycloak admin, which no captured feed exposes |
| Compliance pass-rate by framework (CIS / HIPAA / SOC2) | `gap` | No framework mapping exists; nearest is constraint rules vs the three violation feeds |


---

### Security · User Risk

The estate cut by identity — breadth-vs-depth quadrant, app × user intensity, deactivated accounts still moving, and a risk register whose scoring formula is printed on every row.

- **Persona:** Security & Risk
- **Modelled on:** Discovery recommendation · the user-side angles the Reco screens imply
- **Route:** `/insights/user-risk`
- **Feeds:** `browser-events`, `cloud-ai-platform`, `dlp-violations`, `security-violations`, `responsible-ai-violations`, `users`
- **Components documented:** 11 · **cross-feed joins:** 11

Every widget reads one profile set, keyed on a raw case-sensitive email string. `cost-users` is requested by this page but never read.

#### Identity profiles (shared by every panel)

One profile per identity the estate saw, assembled from four feeds plus the directory.

**Reads**

- `browser-events` `live` — `userEmail`, `actionTaken`, `sourceApplication`, `timestamp`
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`
- `dlp-violations` `documented` — `(whole row)`
- `security-violations` `documented` — `(whole row)`
- `responsible-ai-violations` `documented` — `(whole row)`
- `users` `live` — `email`, `firstName`, `lastName`, `isActive`, `roles`, `lastLogin`

**Rule.** Events give counts, blocked counts, apps touched and last-seen; AI grants increment a grant count; each violation naming the identity increments findings; the directory adds names and the deactivated / stale-admin flags.

**Cross-feed joins**

- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.
- `cloud-ai-platform.userIdentifier` ↔ `browser-events.userEmail` — **exact string equality**. Assumed to be an email. A GUID or UPN silently creates a second, phantom identity instead of merging.
- `dlp-violations (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.
- `security-violations (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.
- `responsible-ai-violations (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- Keys are raw email strings with no normalisation, so a case or domain difference creates two identities.

#### Risk score (additive points)

A ranking aid, not a measurement — its own gap note says so.

**Reads**

- `dlp-violations` `documented` — `(whole row)`
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`
- `browser-events` `live` — `actionTaken`, `sourceApplication`
- `users` `live` — `isActive`, `roles`, `lastLogin`

**Rule.** Additive: violations ×12 (max 36) · OAuth grants ×8 (max 16) · blocked events ×3 (max 15) · deactivated-but-active flat 25 · inactive admin flat 10 · 5-or-more apps flat 5. Total clamped to 100. Tiers: High ≥50, Elevated ≥25, else Low.

**Read with care**

- The maximum attainable is 107, so the clamp at 100 is reachable and compresses the top of the range.
- Violations are triple-counted against a live tenant, so the violations factor saturates at one real finding rather than three.

#### Identities in the AI estate

**Reads**

- `browser-events` `live` — `userEmail`
- `cloud-ai-platform` `live` — `userIdentifier`

**Rule.** Count of profiles.

**Read with care**

- No feed-presence gate, so this renders 0 rather than an em-dash before data arrives.
- Violation-only identities also create profiles, despite the sub-label saying “events or grants”.

#### High risk

**Reads**

- `dlp-violations` `documented` — `(whole row)`
- `users` `live` — `isActive`, `roles`

**Rule.** Profiles scoring 50 or more.

**Read with care**

- Inherits every caveat of the score.

#### Former-employee activity

**Reads**

- `users` `live` — `isActive`
- `browser-events` `live` — `userEmail`

**Rule.** Profiles whose directory record is inactive and which still have events.

**Cross-feed joins**

- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.
- The sub-line says traffic “after deactivation”, but no timestamp is compared against a deactivation date — no feed carries one.

#### OAuth token holders

**Reads**

- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`

**Rule.** Profiles with at least one AI-service grant row.

**Cross-feed joins**

- `cloud-ai-platform.userIdentifier` ↔ `browser-events.userEmail` — **exact string equality**. Assumed to be an email. A GUID or UPN silently creates a second, phantom identity instead of merging.

**Read with care**

- `cloud-ai-platform` is a change log (`/v1/spm/integrations/changes`), so a row is a grant or scope *event*, not a currently-held token. So this counts identities with grant *events*, not current token holders.

#### Violations naming users

**Reads**

- `dlp-violations` `documented` — `(whole row)`
- `security-violations` `documented` — `(whole row)`
- `responsible-ai-violations` `documented` — `(whole row)`

**Rule.** Sum of per-profile findings.

**Cross-feed joins**

- `all three violation feeds (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.

**Read with care**

- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- Rows where no email-shaped string is found are dropped silently.

#### Former employees still active

Deactivated accounts that are still generating AI traffic.

**Reads**

- `users` `live` — `isActive`, `firstName`, `lastName`, `email`
- `browser-events` `live` — `userEmail`, `sourceApplication`, `timestamp`

**Rule.** Every identity whose directory record is inactive and which still has events, listing the apps touched and the last sighting.

**Cross-feed joins**

- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.

**Read with care**

- The sub-line says traffic came “after deactivation”, but nothing compares a timestamp against a deactivation date — no feed carries one. It means “inactive in the directory AND has events”.
- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations. A deactivated user outside the loaded directory page is invisible here.

#### Breadth vs depth

**Reads**

- `browser-events` `live` — `userEmail`, `sourceApplication`

**Rule.** Apps touched against event volume, split at the medians. Dot colour is the risk tier; a deactivated account draws larger.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations. Per-user event counts are therefore small and the medians unstable.
- Quadrant corner labels are fixed text, not derived from the data.

#### App × user intensity

**Reads**

- `browser-events` `live` — `sourceApplication`, `userEmail`, `domain`, `timestamp`

**Rule.** Top 8 apps by events against the top 10 identities by events; each cell is that pair’s event count.

**Cross-feed joins**

- `app name` ↔ `browser-events.domain` — **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.

**Read with care**

- Two hardcoded caps (8 apps × 10 users).
- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.

#### Risk register

**Reads**

- `users` `live` — `email`, `firstName`, `lastName`, `isActive`, `roles`, `lastLogin`
- `browser-events` `live` — `userEmail`, `actionTaken`, `timestamp`

**Rule.** The 25 highest-scoring identities, each row printing its own contributing factors.

**Cross-feed joins**

- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.

**Read with care**

- Capped at 25; the remainder is reported as a count beneath the table, and the quadrant and heatmap above plot the full set.
- The score is a Discovery heuristic over one page per feed — a ranking aid, not a measurement.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Department / org-unit cuts | `gap` | No feed carries a department field; identity is the finest honest cut |


---

### Security · Shadow vs Governed

One number for the board: the share of observed AI traffic that is governed — with the sanction / block / divert levers that move it, and every ungoverned app queued for remediation.

- **Persona:** Security & Risk
- **Modelled on:** Discovery recommendation · the CISO percentage view the Reco authorization workflow implies
- **Route:** `/insights/shadow-governed`
- **Feeds:** `shadow-ai-top-apps`, `browser-events`, `endpoint-apps`, `cloud-ai-platform`, `gateway-monitoring`
- **Components documented:** 10 · **cross-feed joins:** 6

The governed share mixes two time bases on purpose and says so: weights are all-time server aggregates while enforcement shares come from one page of events. `users` is loaded by this page but never read.

#### The observed estate (shared by every panel)

Every observed app with exactly one governance tier.

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`, `eventCount`, `uniqueUserCount`
- `browser-events` `live` — `sourceApplication`, `actionTaken`, `timestamp`, `domain`
- `endpoint-apps` `live` — `name`, `type`
- `cloud-ai-platform` `live` — `isAIService`

**Rule.** Tier is decided in strict precedence: locally sanctioned → locally diverted → locally blocked → policy acted on ≥50% of observed traffic → seen on an endpoint or holding a grant (“visible, unmanaged”) → otherwise shadow. The first four count as governed.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `browser-events.sourceApplication` — **exact string equality**. Both are produced by the same extension, so the names do agree here.
- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.
- `app name` ↔ `browser-events.domain` — **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.

**Not from a feed**

- The first three tiers exist only in this browser’s sanction register. No Airia feed carries a sanction state.

**Read with care**

- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.
- Weight is an all-time server aggregate while enforced share is from one 50-row page — two time bases in one ratio.

#### Governed share

**Reads**

- `shadow-ai-top-apps` `live` — `eventCount`
- `browser-events` `live` — `actionTaken`

**Rule.** Traffic-weighted: events to governed-tier apps over all observed events.

**Not from a feed**

- Sanctioning an app in this browser moves its whole traffic share into the governed band.

**Read with care**

- A snapshot, not a trend — no sanction history exists anywhere.

#### Unmanaged apps

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`

**Rule.** Apps in the visible-unmanaged or shadow tiers.

**Read with care**

- The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.

#### Users on unmanaged AI

**Reads**

- `shadow-ai-top-apps` `live` — `uniqueUserCount`

**Rule.** Sum of unique users across unmanaged apps — app-user pairs, so one person can count more than once.

**Read with care**

- An app seen only in browser-events contributes 0, because unique-user counts exist only on the top-apps aggregate. An undercount, and not flagged on screen.

#### Policy actions in window

**Reads**

- `browser-events` `live` — `actionTaken`

**Rule.** Events matching block, warn, deny or redirect.

**Read with care**

- “Window” means the loaded page, not a time range.

#### Governed backbone

**Reads**

- `gateway-monitoring` `live` — `(server total)`, `requestModel`

**Rule.** Server-reported gateway request total, with distinct models from the loaded rows.

**Read with care**

- This card mixes scopes: the headline is a server total while the chart beside it is computed from the loaded page, so the trend is not the trend of the headline. The real distinct-model list is a separate endpoint that Discovery does not call.

#### The split

**Reads**

- `shadow-ai-top-apps` `live` — `eventCount`
- `browser-events` `live` — `actionTaken`

**Rule.** Traffic weight per tier as a 100% stacked bar, with the tier rule printed beneath it.

**Not from a feed**

- Tier assignment can be changed by the local register.

**Read with care**

- Percentages are of loaded/aggregated weight, not tenant traffic.

#### Governance ladder

**Reads**

- `shadow-ai-top-apps` `live` — `sourceApplication`, `eventCount`, `uniqueUserCount`
- `browser-events` `live` — `actionTaken`, `timestamp`
- `endpoint-apps` `live` — `name`, `type`
- `cloud-ai-platform` `live` — `isAIService`

**Rule.** Every observed app with its tier, weight, users and signals. Sanction / Block / Divert write to the local register.

**Cross-feed joins**

- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.

**Not from a feed**

- All three action buttons write to browser storage only. They mirror the browser policy’s block list and redirect mappings, which have no captured endpoint — the browser-policy feed has no endpoint at all.

**Read with care**

- Category is the endpoint app type and is blank for any app the fuzzy endpoint match missed.

#### Why the number can move

What would actually shift the governed share, and what would not.

**Reads**

- `gateway-monitoring` `live` — `(server total)`, `requestModel`
- `shadow-ai-top-apps` `live` — `eventCount`

**Rule.** Two live figures inside otherwise static copy: the gateway request total with its distinct model count, and the share of observed traffic belonging to unmanaged apps.

**Read with care**

- States plainly that this is a snapshot, not a trend — no sanction history exists anywhere in the catalog.

#### Register

**Rule.** What has been sanctioned, blocked or diverted in this browser, with a locally-stamped time.

**Not from a feed**

- Depends on browser-local state. It is an annotation of intent, not tenant state, and it is lost when the browser store is cleared. Nothing here has been sent to the tenant.

**Read with care**

- Entirely non-feed. Clearing the register removes it with no server-side trace, because there never was one.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Sanction / authorization state per app | `partial` | No sanction-state field on any feed — a local register stands in, labelled as such |
| Block an unsanctioned app | `gap` | Browser policy block list exists in the product but has no captured endpoint — recorded locally |
| Divert users to a sanctioned alternative | `gap` | Mirrors the browser policy redirectMappings (same uncaptured endpoint) — local mapping with target picker |
| Governed share trended over time | `gap` | No sanction history exists anywhere — snapshot only until a real register lands in the product |


---

### Privacy · Data Exposure

What left the boundary — data types, severities, outcomes (blocked / redacted / alerted), daily shape, and the identities and apps behind it, each drillable to its full record.

- **Persona:** Privacy Teams
- **Modelled on:** Discovery recommendation · the Privacy persona from the SAIG framing
- **Route:** `/insights/privacy-exposure`
- **Feeds:** `dlp-violations`, `security-violations`, `responsible-ai-violations`, `shadow-ai-top-apps`, `browser-events`, `users`
- **Components documented:** 12 · **cross-feed joins:** 9

Every field on this page is read defensively, because the violation feeds declare no columns. Each reader tries a list of candidate keys in order and reports absence rather than guessing a zero.

#### Violation normalisation (shared)

How an unconfirmed violation row is turned into a usable record.

**Reads**

- `dlp-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `policyName|ruleName|violationType|title|name|reason|description`, `timestamp|createdAt|occurredAt|detectedAt|startTime`, `userEmail|userIdentifier|userName|email|user`, `dataTypes|dataType|detectedEntities|entities|infoTypes|classifications`, `action|actionTaken|outcome|disposition|enforcementAction`
- `security-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `timestamp|createdAt|occurredAt|detectedAt|startTime`, `userEmail|userIdentifier|userName|email|user`
- `responsible-ai-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `timestamp|createdAt|occurredAt|detectedAt|startTime`, `userEmail|userIdentifier|userName|email|user`

**Rule.** For each aspect the first non-empty candidate key wins. A missing severity defaults to High for DLP and security rows, Medium for responsible-AI. A missing user falls back to any email-shaped string on the row.

**Cross-feed joins**

- `all three violation feeds (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- A severity default of High means rows with no severity field land in the Critical/High KPI.

#### DLP violations

**Reads**

- `dlp-violations` `documented` — `(row count)`, `(server total)`

**Rule.** Loaded row count, with the server total shown beside it when larger.

**Read with care**

- Because the bitmask requests all types, this is every violation type, not DLP alone.
- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.

#### Critical / High

**Reads**

- `dlp-violations` `documented` — `severity|severityLevel|riskLevel|risk`

**Rule.** Violations ranking Critical or High.

**Read with care**

- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- Rows with no severity field default to High and are counted here.

#### Stopped at source

**Reads**

- `dlp-violations` `documented` — `action|actionTaken|outcome|disposition|enforcementAction`

**Rule.** Share of rows carrying an outcome whose outcome reads blocked or redacted.

**Read with care**

- The denominator is only rows that carry any outcome field; with none, the tile reads an em-dash rather than 0%.

#### Identities implicated

**Reads**

- `dlp-violations` `documented` — `userEmail|userIdentifier|userName|email|user`

**Rule.** Distinct identities named on a violation.

**Cross-feed joins**

- `all three violation feeds (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.

**Read with care**

- Any email-shaped string anywhere on the row counts as an identity, including one in free text.

#### Apps implicated

**Reads**

- `dlp-violations` `documented` — `(whole row)`
- `shadow-ai-top-apps` `live` — `sourceApplication`
- `browser-events` `live` — `sourceApplication`, `domain`

**Rule.** Distinct observed apps mentioned anywhere on a violation row.

**Cross-feed joins**

- `the violation feeds (whole row)` ↔ `app name or resolved domain` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds carry no application field at all, so the app is inferred from any string on the row.
- `app name` ↔ `browser-events.domain` — **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.

**Read with care**

- First match wins, so a row mentioning two apps is attributed to one, and the order of the app list decides which.

#### Violations, last 14 days

**Reads**

- `dlp-violations` `documented` — `timestamp|createdAt|occurredAt|detectedAt|startTime`

**Rule.** Fourteen day buckets stacked by violation kind.

**Read with care**

- One page per feed, so days before the window edge read as zero here — not as calm.
- Bucket keys are UTC dates while labels are local, so a row near midnight can land in the neighbouring bar.

#### Severity & outcome

**Reads**

- `dlp-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `action|actionTaken|outcome|disposition|enforcementAction`

**Rule.** Donut over the fixed set Critical / High / Medium / Low; three outcome bars for Blocked / Redacted / Alerted.

**Read with care**

- A severity outside those four is absent from the ring but still inside the centre total, so the ring will not sum to the number in the middle.
- An outcome outside those three regexes is counted in the denominator but shown in no bar.

#### Data types detected

**Reads**

- `dlp-violations` `documented` — `dataTypes|dataType|detectedEntities|entities|infoTypes|classifications`

**Rule.** Frequency of each detected data type across all violations, top 8.

**Read with care**

- The sub-line says “what the DLP engine saw”, but the map is built from all three kinds.
- Rows naming no recognisable type are reported as unclassified rather than zero.

#### Exposure by application

**Reads**

- `dlp-violations` `documented` — `(whole row)`
- `shadow-ai-top-apps` `live` — `sourceApplication`

**Rule.** Per matched app, counts by kind, top 8 by total.

**Cross-feed joins**

- `the violation feeds (whole row)` ↔ `app name or resolved domain` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds carry no application field at all, so the app is inferred from any string on the row.

**Read with care**

- Violations matching no observed app are simply absent from the panel.

#### Recent violations

The newest violations, in order, each opening its full record.

**Reads**

- `dlp-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `policyName|ruleName|violationType|title|name|reason|description`, `timestamp|createdAt|occurredAt|detectedAt|startTime`, `userEmail|userIdentifier|userName|email|user`, `dataTypes|dataType|detectedEntities|entities|infoTypes|classifications`, `action|actionTaken|outcome|disposition|enforcementAction`
- `security-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `timestamp|createdAt|occurredAt|detectedAt|startTime`, `userEmail|userIdentifier|userName|email|user`
- `responsible-ai-violations` `documented` — `severity|severityLevel|riskLevel|risk`, `timestamp|createdAt|occurredAt|detectedAt|startTime`, `userEmail|userIdentifier|userName|email|user`

**Rule.** All normalised violations sorted newest first, capped at 12 with the remainder counted.

**Cross-feed joins**

- `the violation feeds (whole row)` ↔ `app name or resolved domain` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds carry no application field at all, so the app is inferred from any string on the row.
- `the violation feeds (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.

**Read with care**

- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.
- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- The drill-in renders only the fields actually present, so an absent field shows as absent rather than as a guessed value.

#### Top implicated identities

**Reads**

- `dlp-violations` `documented` — `userEmail|userIdentifier|userName|email|user`, `severity|severityLevel|riskLevel|risk`, `dataTypes|dataType|detectedEntities|entities|infoTypes|classifications`
- `users` `live` — `email`, `firstName`, `lastName`

**Rule.** Per identity, total violations, worst severity and deduplicated data types; top 8.

**Cross-feed joins**

- `the violation feeds (whole row)` ↔ `an email-shaped string` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds declare no columns, so the user can only be found by shape, not by field.
- `violation user` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations. So most identities will not resolve to a name.
- Worst severity floors at Low even for rows with no severity field.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| DLP incident feed with drill-in | `partial` | /v1/Feed/policy-violations (DLP bitmask), each row opening a full-record sheet with evidence links |
| Data-type breakdown (PII, source, credentials…) | `partial` | Read defensively from the rows (dataTypes / detectedEntities / …) — live field names unconfirmed; unclassified rows counted as unclassified |
| Stopped-at-source rate | `partial` | Outcome field (blocked / redacted / alerted) where rows carry one |
| Violations trended daily | `partial` | Timestamps across the loaded windows — days beyond the window edge read as absent, not calm |


---

### Platform · MCP & Gateway

The tool surface behind the agents — MCP inventory with routing state, call health from the gateway log, traffic by model, and the constraint rules governing tool use.

- **Persona:** Platform & Builders
- **Modelled on:** Discovery recommendation · the Platform & Builders persona from the SAIG framing
- **Route:** `/insights/platform-mcp`
- **Feeds:** `mcp-tools`, `mcp-request-log`, `constraint-rules`, `agent-constraint-enforcement`, `gateway-monitoring`, `cost-tools`
- **Components documented:** 9 · **cross-feed joins:** 4

Two hosts and two windows. The tool registry is all-time on the API host; the request log is a fixed 7-day window on the MCP-gateway host, and nothing keys one to the other.

#### MCP tools registered

**Reads**

- `mcp-tools` `live` — `(row count)`

**Rule.** Row count of the tools page.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations. The endpoint’s own total is not read, so a larger registry reads short with no indication.

#### Gateway-routed

**Reads**

- `mcp-tools` `live` — `routeThroughACC`

**Rule.** Share of tools whose routeThroughACC is not strictly false.

**Read with care**

- A null or absent routeThroughACC counts as routed here, but renders as “Direct” in the inventory table below — the two disagree.

#### MCP calls

**Reads**

- `mcp-request-log` `live` — `(row count)`, `(server total)`

**Rule.** Loaded call count, with the 7-day server total beside it.

**Read with care**

- The MCP request log is fixed to a 7-day window on a different host (`{tenant}.mcp-gateway.airia.ai`) and capped at 50 calls.

#### Failed calls

**Reads**

- `mcp-request-log` `live` — `status`

**Rule.** Calls whose status does not read as success, ok or a 2xx code.

**Read with care**

- A missing or empty status reads as failed.
- The MCP request log is fixed to a 7-day window on a different host (`{tenant}.mcp-gateway.airia.ai`) and capped at 50 calls.

#### Constraint rules

**Reads**

- `constraint-rules` `documented` — `(row count)`
- `agent-constraint-enforcement` `documented` — `action`

**Rule.** Rule count, with blocked decisions beside it.

**Cross-feed joins**

- `constraint-rules row` ↔ `agent-constraint-enforcement row` — **NO JOIN EXISTS**. Two feeds counted independently in one tile; nothing keys a rule to the decision it produced.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- Only active rules are requested, so inactive ones are excluded from the count.

#### MCP service inventory

**Reads**

- `mcp-tools` `live` — `name`, `provider`, `apiEndpoint`, `projectName`, `routeThroughACC`, `useJwtForwarding`
- `mcp-request-log` `live` — `assetName`, `status`, `startTime`

**Rule.** Per tool: matched calls, failures and last call time, ranked by calls.

**Cross-feed joins**

- `mcp-request-log.assetName` ↔ `mcp-tools.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. The tool registry and the request log live on different hosts with no shared id.

**Read with care**

- The MCP request log is fixed to a 7-day window on a different host (`{tenant}.mcp-gateway.airia.ai`) and capped at 50 calls. So “calls, window” is bounded by 50 calls across ALL tools.
- Last-call time is compared as a string rather than a date.
- re-routing a tool has no wired endpoint.

#### Gateway traffic by model

**Reads**

- `gateway-monitoring` `live` — `requestModel`, `providerType`, `totalTokens`, `statusCode`

**Rule.** Requests, tokens and errors grouped by model, top 8. A non-2xx status counts as an error.

**Read with care**

- The latest gateway page only — 50 rows out of a very large total, and the panel says so.
- A missing status code counts as an error.

#### Tool executions, 30d

**Reads**

- `cost-tools` `live` — `toolName`, `totalExecutions`, `successRate`

**Rule.** Top 8 tools by executions in the 30-day rollup.

**Cross-feed joins**

- `cost-tools.toolName` ↔ `mcp-tools.name` — **DELIBERATELY NOT JOINED**. The panel mixes MCP servers and built-ins and says so; cost-tools.mcpServerId is available but not read, so no tool here is tied to a registry row.

**Read with care**

- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.
- Tool executions carry no token cost, so the cost columns are zero by design.

#### Guardrails on tool use

**Reads**

- `constraint-rules` `documented` — `name`
- `agent-constraint-enforcement` `documented` — `action`, `toolName`, `agentName`, `timestamp`

**Rule.** Rule-name chips beside the most recent enforcement decisions.

**Cross-feed joins**

- `constraint-rules row` ↔ `agent-constraint-enforcement row` — **NO JOIN EXISTS**. Rules and decisions are rendered side by side; no linkage is available.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively. The field names action, toolName and agentName are all guesses.
- The `details` field arrives as a JSON string and is never parsed.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Guardrail rules vs decisions | `partial` | Constraint Rules + Agent Constraint Enforcement (documented, unconfirmed live) |


---

### FinOps · Spend by Identity

Where the AI money goes — spend by person, agent, and model; budgets against limits with blocked spend visible; and the cost of executions that never succeed.

- **Persona:** Finance / FinOps
- **Modelled on:** Discovery recommendation · the Finance / FinOps persona from the SAIG framing
- **Route:** `/insights/finops-spend`
- **Feeds:** `cost-models`, `cost-agents`, `budget-evaluations`, `cost-users`, `users`, `budget-spend-chart`
- **Components documented:** 10 · **cross-feed joins:** 2

Every figure is a 30-day rollup capped at 50 rows and sorted server-side by cost, so every total on this page is a floor. All dollar values are rounded to whole dollars.

#### Model spend, 30d

**Reads**

- `cost-models` `live` — `totalCost`

**Rule.** Sum of totalCost over the loaded models.

**Read with care**

- A floor, stated in the tile hint: the /totals sibling endpoint reports the tenant-wide figure and is not called.
- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.

#### Tokens, 30d

**Reads**

- `cost-models` `live` — `totalInputTokens`, `totalOutputTokens`

**Rule.** Input plus output tokens summed over loaded models.

**Read with care**

- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.
- The input/output split is computed and then discarded.

#### Spend with zero outcomes

**Reads**

- `cost-agents` `documented` — `successRate`, `totalExecutions`, `totalCost`

**Rule.** Cost of agents with executions and a success rate of exactly 0.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively. Discovery omits the ProjectId filter Airia’s own UI sends.
- Strict zero here, but the remediation queue also accepts the string "0" — the two can disagree by one agent.

#### Budgets blocking

**Reads**

- `budget-evaluations` `documented` — `result`

**Rule.** Budgets whose result reads as blocking, with warnings beside them.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively. The path was confirmed only by a probe, not a captured session.
- The sub-label prints “requests being refused” even when nothing is blocking, whenever there are no warnings.

#### Identities with spend

**Reads**

- `cost-users` `live` — `(row count)`

**Rule.** Row count of the per-user rollup page.

**Read with care**

- Capped at 50 by construction — this number cannot exceed the page size. The /users/totals sibling is not called.

#### Spend by identity

**Reads**

- `cost-users` `live` — `userId`, `totalCost`, `totalExecutions`
- `users` `live` — `id`, `firstName`, `lastName`, `email`

**Rule.** Top 8 identities by cost.

**Cross-feed joins**

- `cost-users.userId (GUID)` ↔ `users.id` — **exact string equality**. The cost rollups key on GUID only; the feed’s own note prescribes this join. Unresolved rows display a raw GUID.

**Read with care**

- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations. The join fails for most tenants, and unresolved rows render a raw GUID that is not clickable.
- No feed carries a department, so identity is the finest available cut.

#### Spend by agent

**Reads**

- `cost-agents` `documented` — `agentName`, `totalCost`, `totalExecutions`, `successRate`

**Rule.** Top 8 agents by cost; a zero-success agent with executions is flagged as paying for failure.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.

#### Spend by model

**Reads**

- `cost-models` `live` — `modelName`, `totalCost`

**Rule.** Top 6 models as donut slices, the remainder summed into one “N more” slice.

**Read with care**

- The centre label admits the page-sample scope.
- A non-numeric cost contributes zero.

#### Budgets against limits

**Reads**

- `budget-evaluations` `documented` — `budgetName`, `level`, `period`, `spent`, `limit`, `percentUsed`, `thresholdPercent`, `result`

**Rule.** Every loaded budget ranked by percent used, with a tick at its threshold.

**Cross-feed joins**

- `budget-evaluations.level` ↔ `cost-users / cost-agents` — **NOT JOINED**. level is the axis the API implies for attributing spend to a budget, but nothing on this page uses it.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- Bars clamp at 100%, so a budget at 300% used looks identical to one exactly at its limit.
- The sub-title says breaches are auto-queued in Remediation — true, but that page applies a DIFFERENT breach rule, firing on percent-used against threshold regardless of result.

#### Daily charged spend

**Reads**

- `budget-spend-chart` `documented` — `date`, `counted`, `warning`, `blocked`

**Rule.** Stacked bars per day bucket.

**Read with care**

- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- Only a day granularity is sent — no start or end date — so the window is whatever the server defaults to.
- The x label is a character slice of the date string rather than a parsed date.
- The response carries a summary object that is not read.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Spend by agent / workflow | `partial` | Cost by Agent rollup — tenant-wide call documented, unconfirmed; 0%-success spend flagged as waste |
| Budget enforcement | `partial` | BudgetEvaluationFeed by-evaluation + spend-chart — spec-documented, path confirmed by probe |
| Chargeback / showback by department | `gap` | No department or cost-centre field anywhere in the catalog |


---

### Remediation Center

Every actionable finding the feeds can derive — violations, identity hygiene, token grants, ungoverned shadow apps, failing agents, unrouted MCP tools, budget breaches — in one queue with statuses, notes, and the actions that honestly apply.

- **Persona:** Security & Risk
- **Modelled on:** Discovery recommendation · closes the loop the competitor's approve / revoke / block workflows imply
- **Route:** `/insights/remediation`
- **Feeds:** `dlp-violations`, `security-violations`, `responsible-ai-violations`, `users`, `browser-events`, `cloud-ai-platform`, `cost-agents`, `mcp-tools`, `shadow-ai-top-apps`, `endpoint-apps`, `budget-evaluations`
- **Components documented:** 10 · **cross-feed joins:** 6

The queue is derived on every load from eleven feeds and then overlaid with three separate browser-local stores. Nothing here is case state in Airia: closing an item never hides the underlying record.

#### The derived queue (shared by every panel)

Ten kinds of actionable finding, each from a named feed.

**Reads**

- `dlp-violations` `documented` — `(whole row)`
  <br/>Every row becomes an item; severity from the row, defaulting to High.
- `security-violations` `documented` — `(whole row)`
  <br/>As above.
- `responsible-ai-violations` `documented` — `(whole row)`
  <br/>As above.
- `users` `live` — `isActive`, `roles`, `lastLogin`, `email`
  <br/>Former-employee activity (Critical) and inactive admin (Medium).
- `browser-events` `live` — `userEmail`, `sourceApplication`, `timestamp`
  <br/>Proves a deactivated account is still generating traffic.
- `cloud-ai-platform` `live` — `isAIService`, `userIdentifier`, `appName`
  <br/>OAuth grant (Medium) — the one item type with a documented close route.
- `cost-agents` `documented` — `agentName`, `successRate`, `totalExecutions`
  <br/>Failing agent (High).
- `mcp-tools` `live` — `name`, `routeThroughACC`
  <br/>Unrouted MCP tool (Medium).
- `shadow-ai-top-apps` `live` — `sourceApplication`, `uniqueUserCount`
  <br/>Ungoverned AI app — High at 20+ users, else Medium.
- `endpoint-apps` `live` — `name`
  <br/>Feeds the governance tier that decides whether a shadow item is raised.
- `budget-evaluations` `documented` — `budgetName`, `result`, `percentUsed`, `thresholdPercent`
  <br/>Budget breach — High when blocking, else Medium.

**Rule.** Each rule above emits items with a stable key, sorted by severity then recency.

**Cross-feed joins**

- `browser-events.userEmail` ↔ `users.email` — **exact string equality**. Anyone outside the single 50-row directory page resolves to no name and no identity flags.
- `the violation feeds (whole row)` ↔ `app name or resolved domain` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The violation feeds carry no application field at all, so the app is inferred from any string on the row.
- `cloud-ai-platform.appName` ↔ `cloud-ai-platform (whole row, isAIService only)` — **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)**. The grant feed names apps in the provider’s vocabulary, not the browser’s.
- `shadow-ai-top-apps.sourceApplication` ↔ `endpoint-apps.name` — **normalised substring (lowercase, strip non-alphanumerics, then substring either way)**. No feed carries a shared application identifier, so the app estate can only be tied together by name. A short name over-matches: “Claude” also matches “claude-code-mcp”.
- `shadow-ai-top-apps.sourceApplication` ↔ `browser-events.sourceApplication` — **exact string equality**. Both are produced by the same extension, so the names do agree here.

**Not from a feed**

- The sanction register SUPPRESSES shadow items: registering an app locally removes its finding from the queue.

**Read with care**

- The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples. Here that means one real violation can produce three separate queue items, since the item key includes the feed id.
- The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.
- One page only — the feed is fetched at 50 rows and never paginated. Counts are floors, not populations.

#### Queue

**Reads**

- `dlp-violations` `documented` — `(via derivation)`

**Rule.** Total derived items across all eleven feeds.

**Read with care**

- Every constituent is one page, so the queue is a floor.

#### Open

**Rule.** Items with no locally recorded status, which is the default.

**Not from a feed**

- Status comes from browser storage, joined to derived items by the item key.

**Read with care**

- On a fresh browser every item is Open, because there is no server-side case state.

#### Being worked

**Rule.** Items marked acknowledged or in progress.

**Not from a feed**

- Depends on browser-local state. It is an annotation of intent, not tenant state, and it is lost when the browser store is cleared.

#### Resolved

**Rule.** Items marked resolved in this browser.

**Not from a feed**

- Depends on browser-local state. It is an annotation of intent, not tenant state, and it is lost when the browser store is cleared. Resolving an item changes nothing in Airia.

#### Dismissed

**Rule.** Items accepted as-is in this browser.

**Not from a feed**

- Depends on browser-local state. It is an annotation of intent, not tenant state, and it is lost when the browser store is cleared.

#### Open by severity

**Reads**

- `dlp-violations` `documented` — `severity|severityLevel|riskLevel|risk`

**Rule.** Open items bucketed Critical / High / Medium / Low.

**Read with care**

- An item whose severity string is unrecognised lands in no bucket, so the segments can sum to less than the open count in the sub-title.

#### Age of open items

**Reads**

- `dlp-violations` `documented` — `timestamp|createdAt|occurredAt|detectedAt|startTime`
- `browser-events` `live` — `timestamp`
- `users` `live` — `lastLogin`
- `cloud-ai-platform` `live` — `occurredAt`
- `mcp-tools` `live` — `createdAt`

**Rule.** Days since each item’s own timestamp, bucketed 0–2d / 3–7d / 1–2w / 2–4w / >30d.

**Read with care**

- Failing-agent and budget items carry NO timestamp by construction, so they are counted as undated and never plotted — the panel states how many.

#### Queue table

**Reads**

- `dlp-violations` `documented` — `(via derivation)`

**Rule.** Filterable by status, type and free text; sorted by status then severity. Capped at 30 rows with the remainder counted.

**Not from a feed**

- The free-text search matches the derived record INCLUDING the locally stored note and status, not the raw feed row.

**Read with care**

- Type counts in the filter chips are over all statuses, while the severity and age panels above are over open items only.

#### Item drill-in

**Reads**

- `cloud-ai-platform` `live` — `appName`, `userIdentifier`

**Rule.** The full record, status controls, a local note, and the revoke action where it applies.

**Cross-feed joins**

- `item.app (matched estate name) or the raw grant appName` ↔ `item.user` — **concatenated into one local storage key**. Two different app-name spaces can therefore share one key slot.

**Not from a feed**

- Statuses, notes and the revoke flag live in this browser only.

**Read with care**

- The revoke route POST /v1/spm/integrations/records/{id}/revoke is documented but NOT WIRED — the button records intent locally.

**Declared gaps and partials on this dashboard**

| Their widget | Status | Why |
|---|---|---|
| Case statuses and notes | `partial` | Local annotations (open / acknowledged / in progress / resolved / dismissed) — no captured Airia feed exposes case management |
| Revoke token action | `partial` | Documented route POST /v1/spm/integrations/records/{id}/revoke — recorded locally, resolves the queue item, surfaces on the app and user pages |
| Block / sanction workflows | `gap` | Browser and endpoint block lists have no captured endpoint (the Browser Policy gap) — suggested actions are stated as process instead |

## Appendix A — every cross-feed join

68 joins across the nine dashboards. None of them is a key lookup; each is a match
rule over values two feeds happen to express similarly.

- **whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)** — 22
- **exact string equality** — 21
- **normalised substring (lowercase, strip non-alphanumerics, then substring either way)** — 9
- **exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way)** — 6
- **NO JOIN EXISTS** — 3
- **no join — two populations printed as a ratio** — 1
- **no join — a ratio of two populations** — 1
- **exact string equality (case-sensitive, unnormalised)** — 1
- **regex over JSON.stringify(roles)** — 1
- **DELIBERATELY NOT JOINED** — 1
- **NOT JOINED** — 1
- **concatenated into one local storage key** — 1

| Left | Right | Rule | Used by |
|---|---|---|---|
| `shadow-ai-top-apps.sourceApplication` | `browser-events.sourceApplication` | exact string equality | Insights index (/insights) → Persona roll-up tiles |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Insights index (/insights) → Persona roll-up tiles |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Insights index (/insights) → Persona roll-up tiles |
| `browser-events.userEmail` | `users.email` | exact string equality | Insights index (/insights) → Persona roll-up tiles |
| `shadow-ai-top-apps.sourceApplication` | `browser-events.sourceApplication` | exact string equality | AI App Discovery → AI apps discovered |
| `cloud-ai-platform.userIdentifier` | `browser-events.userEmail` | exact string equality | AI App Discovery → People seen using AI |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | AI App Discovery → OAuth grants to AI |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | AI App Discovery → Apps by discovery method |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | AI App Discovery → Apps by discovery method |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | AI App Discovery → Apps by risk band |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | AI App Discovery → Apps by risk band |
| `dlp-violations (whole row)` | `app name or resolved domain` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | AI App Discovery → Apps by risk band |
| `security-violations (whole row)` | `app name or resolved domain` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | AI App Discovery → Apps by risk band |
| `shadow-ai-top-apps.sourceApplication` | `browser-events.sourceApplication` | exact string equality | AI App Discovery → Apps by risk band |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | AI App Discovery → Top app categories |
| `cloud-ai-platform.userIdentifier` | `browser-events.userEmail` | exact string equality | AI App Discovery → Users by activity level |
| `shadow-ai-top-apps.sourceApplication` | `browser-events.sourceApplication` | exact string equality | AI App Discovery → Inventory — Apps tab |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | AI App Discovery → Inventory — Apps tab |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | AI App Discovery → Inventory — Apps tab |
| `app name` | `browser-events.domain` | exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way) | AI App Discovery → Inventory — Apps tab |
| `browser-events.userEmail` | `users.email` | exact string equality | AI App Discovery → Inventory — Users tab |
| `cloud-ai-platform.userIdentifier` | `browser-events.userEmail` | exact string equality | AI App Discovery → Inventory — Users tab |
| `app name` | `browser-events.domain` | exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way) | AI App Discovery → Inventory — Users tab |
| `cost-users (population)` | `users (population)` | no join — two populations printed as a ratio | Executive · AI Adoption → Active AI users, 30d |
| `app name` | `browser-events.domain` | exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Executive · AI Adoption → Top AI apps |
| `shadow-ai-top-apps.uniqueUserCount` | `users (total)` | no join — a ratio of two populations | Executive · AI Adoption → Top AI apps |
| `inventory-agents.provider` | `inventory-external-agents.provider` | exact string equality (case-sensitive, unnormalised) | Executive · AI Adoption → Agentic platforms |
| `cost-users.userId (GUID)` | `users.id` | exact string equality | Executive · AI Adoption → Adoption by user |
| `users.roles` | `/admin/i` | regex over JSON.stringify(roles) | Executive · Governance & Risk → Inactive admins |
| `constraint-rules row` | `a violation row` | NO JOIN EXISTS | Executive · Governance & Risk → Policy set vs violations |
| `browser-events.userEmail` | `users.email` | exact string equality | Security · User Risk → Identity profiles (shared by every panel) |
| `cloud-ai-platform.userIdentifier` | `browser-events.userEmail` | exact string equality | Security · User Risk → Identity profiles (shared by every panel) |
| `dlp-violations (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Security · User Risk → Identity profiles (shared by every panel) |
| `security-violations (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Security · User Risk → Identity profiles (shared by every panel) |
| `responsible-ai-violations (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Security · User Risk → Identity profiles (shared by every panel) |
| `browser-events.userEmail` | `users.email` | exact string equality | Security · User Risk → Former-employee activity |
| `cloud-ai-platform.userIdentifier` | `browser-events.userEmail` | exact string equality | Security · User Risk → OAuth token holders |
| `all three violation feeds (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Security · User Risk → Violations naming users |
| `browser-events.userEmail` | `users.email` | exact string equality | Security · User Risk → Former employees still active |
| `app name` | `browser-events.domain` | exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Security · User Risk → App × user intensity |
| `browser-events.userEmail` | `users.email` | exact string equality | Security · User Risk → Risk register |
| `shadow-ai-top-apps.sourceApplication` | `browser-events.sourceApplication` | exact string equality | Security · Shadow vs Governed → The observed estate (shared by every panel) |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Security · Shadow vs Governed → The observed estate (shared by every panel) |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Security · Shadow vs Governed → The observed estate (shared by every panel) |
| `app name` | `browser-events.domain` | exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Security · Shadow vs Governed → The observed estate (shared by every panel) |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Security · Shadow vs Governed → Governance ladder |
| `shadow-ai-top-apps.sourceApplication` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Security · Shadow vs Governed → Governance ladder |
| `all three violation feeds (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Violation normalisation (shared) |
| `all three violation feeds (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Identities implicated |
| `the violation feeds (whole row)` | `app name or resolved domain` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Apps implicated |
| `app name` | `browser-events.domain` | exact string equality, latest timestamp wins; then a 15-entry built-in domain table by normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Privacy · Data Exposure → Apps implicated |
| `the violation feeds (whole row)` | `app name or resolved domain` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Exposure by application |
| `the violation feeds (whole row)` | `app name or resolved domain` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Recent violations |
| `the violation feeds (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Recent violations |
| `the violation feeds (whole row)` | `an email-shaped string` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Privacy · Data Exposure → Top implicated identities |
| `violation user` | `users.email` | exact string equality | Privacy · Data Exposure → Top implicated identities |
| `constraint-rules row` | `agent-constraint-enforcement row` | NO JOIN EXISTS | Platform · MCP & Gateway → Constraint rules |
| `mcp-request-log.assetName` | `mcp-tools.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Platform · MCP & Gateway → MCP service inventory |
| `cost-tools.toolName` | `mcp-tools.name` | DELIBERATELY NOT JOINED | Platform · MCP & Gateway → Tool executions, 30d |
| `constraint-rules row` | `agent-constraint-enforcement row` | NO JOIN EXISTS | Platform · MCP & Gateway → Guardrails on tool use |
| `cost-users.userId (GUID)` | `users.id` | exact string equality | FinOps · Spend by Identity → Spend by identity |
| `budget-evaluations.level` | `cost-users / cost-agents` | NOT JOINED | FinOps · Spend by Identity → Budgets against limits |
| `browser-events.userEmail` | `users.email` | exact string equality | Remediation Center → The derived queue (shared by every panel) |
| `the violation feeds (whole row)` | `app name or resolved domain` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Remediation Center → The derived queue (shared by every panel) |
| `cloud-ai-platform.appName` | `cloud-ai-platform (whole row, isAIService only)` | whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring) | Remediation Center → The derived queue (shared by every panel) |
| `shadow-ai-top-apps.sourceApplication` | `endpoint-apps.name` | normalised substring (lowercase, strip non-alphanumerics, then substring either way) | Remediation Center → The derived queue (shared by every panel) |
| `shadow-ai-top-apps.sourceApplication` | `browser-events.sourceApplication` | exact string equality | Remediation Center → The derived queue (shared by every panel) |
| `item.app (matched estate name) or the raw grant appName` | `item.user` | concatenated into one local storage key | Remediation Center → Item drill-in |

## Appendix B — fields that exist in no feed

These are not oversights in the rebuild; nothing in the catalog supplies them, so any widget
needing one is a declared gap rather than an approximation.

| Field | Consequence |
|---|---|
| department / org-unit / cost-centre | No departmental cut of adoption, risk or spend is possible. The finest honest grouping is the identity, or the `roles` array on `/v1/Users`. |
| MFA state | No "accounts without MFA" widget. It lives in Keycloak admin, which no captured feed exposes. |
| compliance-framework mapping (CIS / HIPAA / SOC 2) | No pass-rate by framework. The nearest signal is constraint rules against the three violation feeds. |
| per-app sanction / authorization state | No "IT Approved / To Review / Sanctioned" column. A local register stands in, and it has no history. |
| per-app SSO enablement | `/v1/ExternalIdentityProvider` is tenant-level only. |
| IP address, latitude, longitude | No per-user geography and no map. `gateway-monitoring.countryCode` is the only geographic field in the catalog, and it describes gateway traffic rather than browser users. |
| OAuth scope strings | `cloud-ai-platform` carries `operation`, not a scope, so "reads mail / files" cannot be shown. Grant-vs-browser is used instead. |
| any prior-period baseline | No feed stores yesterday's numbers. Run-over-run movement is kept locally by the posture-history store; the seven `cost-*` rollups are 30-day aggregates with no per-row timestamp and cannot be trended at all. |
