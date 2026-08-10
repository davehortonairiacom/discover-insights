# Discovery

Loads Airia's audit, security, and discovery feeds into one place, and maps them to the fifteen
audit reports in `Airia-Discover-Insights`. The design mirrors the `queue/` app from
`davehortonairiacom/competitive-intel-platform` (branch `feat/competitive-intel-platform`).

**Feeds** is the catalog of endpoints. **Insights** is what you can build with them.

## Stack

React 19 · Vite 7 · Tailwind v4 (config-free, via `@tailwindcss/vite`) · react-router 7

## First run

```bash
npm install
npm run dev      # http://localhost:3000
```

**1. Get a bearer token from the tenant you want to look at.** Sign in to that tenant's Airia UI
in Chrome → DevTools → Network → click any `*.api.airia.ai` request → Headers → copy
`authorization`. The token is scoped to whoever you signed in as, so the whole app shows that
org's estate and nothing else.

**2. Settings → paste it.** Set **Airia API base URL** to the tenant's *API* host
(`https://{tenant}.api.airia.ai` — not the UI host), paste into **Bearer token (JWT)**, hit
**Test** to confirm it answers, then **Save credentials**. Paste it however you copied it — bare,
`Bearer …`, or a whole `Authorization:` header. Once saved, the panel names the user and org the
token belongs to and counts down its remaining life.

**3. You have about five minutes.** Airia's access tokens live ~300 seconds. Everything you
want to load has to load inside that window, so go straight from Settings to whatever you came
to see. When it lapses, requests 401 and the badge reads **Token expired** — re-copy from the
same tab and paste again. If you also hold a long-lived `ak-` API key, add it in Settings and
requests fail over to it on 401/403, which removes most of the time pressure.

**4. Then look at Insights.** Two surfaces, both fed by that one token:

- **Insights** — the fifteen audit reports. **Check signals** on the index calls each report's
  feeds and reports row counts, so you can see which are buildable against *this* tenant before
  opening anything. Six carry live dashboards.
- **Insights Beta** — the persona dashboards (AI Discovery, User Risk, Shadow vs Governed,
  Privacy Exposure, Platform MCP, FinOps, Remediation). Each loads its own feeds on arrival and
  re-runs from the button in its header.
- **Feeds** — the raw catalog. **Run all feeds** calls every mapped endpoint four at a time and
  reports per-feed row counts and failures. Worth doing once on a new tenant: it tells you what
  that tenant actually exposes, and it is the fastest way to spot a token that expired mid-run.

**No token to hand?** The Insights Beta pages have a **Real data / Demo data** switch in the top
bar that populates them with fabricated sample records, so the layouts can be walked through
without a tenant. It is opt-in, banner-flagged on every page, and the Feeds catalog and the
fifteen main insights ignore it — they always read the real API.

```bash
npm run build    # -> dist/
npm run preview  # serve the production build
```

## Connecting to Airia

Four things that are easy to get wrong:

**1. The API host is not the UI host.** Airia serves its UI from `demo.airia.ai` but its API
from `demo.api.airia.ai`. Settings defaults to the API host.

**2. Calls are proxied, not direct.** Airia only accepts requests from its own origin, so a
browser call from `localhost:3000` is blocked by CORS. Everything routes through a small
middleware at `/airia` ([vite.config.js](vite.config.js)), which forwards `Authorization` and
rewrites `Origin`/`Referer`. The upstream host comes from the `x-airia-target` header **per
request**, so the base URL in Settings takes effect without restarting Vite and sibling service
hosts are reachable.

That middleware is hand-rolled rather than `server.proxy`, for a reason worth knowing:
**`server.proxy` has no `router` option.** `router` belongs to `http-proxy-middleware`; Vite uses
`http-proxy`, which silently ignores options it doesn't recognise. A per-request target
configured that way is accepted at startup and then never applied — every request lands on the
single static `target`. That is invisible while all feeds share one host, and shows up as a
mystery `404` the moment one doesn't. Responses now carry `x-airia-upstream` so which service
answered is checkable.

**3. Tokens last ~5 minutes.** Airia issues short-lived Keycloak access tokens
(`exp - iat = 300s`). A pasted token is good for about five minutes; Settings shows who it
belongs to and counts down. For anything durable, use the refresh-token grant against
`{tenant}.identity.airia.ai` — see `docs/api/jwt-auth.md` in
[joerosaairia/se-skills](https://github.com/joerosaairia/se-skills).

**4. Two credentials, with failover.** Settings holds a bearer JWT and/or an `ak-` API key.
Requests try the preferred one and fail over to the other **only on 401/403** — a 404 means the
path is wrong, and retrying would muddy the diagnosis. Whichever credential served a request is
reported on the feed page, and a failover is flagged in amber rather than passing silently.

Which one reaches more is an open question. Per se-skills, the JWT carries user identity (needed
by user-context endpoints) while the API key is a long-lived service credential — but that has
not been measured. To settle it: set **Run with** to `Bearer only`, hit **Run all feeds**, then
repeat with `API key only` and compare. The per-feed row counts give a direct answer.

Note the `ak-` key tested during setup 401'd on every endpoint — its tenant marker decoded to a
different tenant than the demo one, so that was not evidence about API keys in general.

**5. Not every feed is on the same host.** The MCP gateway answers on
`{tenant}.mcp-gateway.airia.ai`, a sibling of the API host. Those feeds carry a `host` function
of the base URL, and the proxy derives the right `Origin` for whichever service it forwards to
(tenant label + registrable domain, so both hosts map to `demo.airia.ai`).

### Where the API is documented

`https://demo.api.airia.ai/docs/` is a Scalar UI whose spec is public:

```
https://demo.api.airia.ai/swagger/v1/swagger.yaml     # 200, 2.5 MB, 931 paths
https://demo.api.airia.ai/docs/swagger/v1/swagger.yaml # 401 — the /docs-relative copy is gated
```

That live spec is **369 paths ahead** of the `docs/api/swagger.yaml` checked into se-skills (931
vs 562) — worth re-pulling before concluding an endpoint doesn't exist. It is where the budget
feeds below came from.

One thing it settles: the spec declares exactly two security schemes, `ApiKey` (`X-API-Key`) and
`Cookies`. There is **no bearer scheme in the published contract** — the JWT works because the
platform accepts its own Keycloak tokens, not because the API advertises it. Scalar is even
configured with `preferredSecurityScheme: ["ApiKey"]`. That is a point in favour of the API key
being the intended long-lived credential, though it still says nothing about relative *scope* —
for that, run the head-to-head below.

Note the marketplace routes are inconsistent: the spec puts budgets on `/marketplace/v1/…` while
the executions feeds answer on `/api/marketplace/v1/…`. If a budget feed 404s, the `/api` prefix
is the first thing to try.

### Getting the token

Chrome's **"Export HAR (sanitized)"** strips `Authorization`, `Cookie`, and `Set-Cookie`, so a
sanitized HAR will not contain it. Read it from DevTools instead: signed-in Airia tab → Network
→ any `demo.api.airia.ai` request → Headers → `authorization`. Or **Copy → Copy as cURL**.

Paste it however you copied it — bare, `Bearer …`, or a whole `Authorization:` header, with or
without quotes or line wrapping. `normalizeToken()` handles all of those.

## Using it

- **Sidebar** — each feed group (Activity, Security Events, Analytics, …) collapses
  independently via its header chevron. Counts stay visible when folded, and the group holding
  the feed you're viewing auto-expands.
- **Run all feeds** — the button on the Feeds page calls every mapped endpoint, 4 at a time,
  and reports row counts and failures per feed as they land. This is the fastest way to find
  out which `documented` paths are actually real. **Run with** pins a single credential so the
  bearer token and API key can be compared head to head.
- **Status filter** — the dropdown beside the search box filters to *Failed in last run*,
  *Loaded OK*, *Loaded but empty*, *Verified live*, *Documented, unconfirmed*, or
  *Not documented*, each with a live count. After a run, a "Show only failures" shortcut
  appears in the progress bar.
- **Drill in** — on feeds that have a `drill`, clicking a table row opens a panel with the
  sub-info behind it: a single record (audit entry, device detail) or a child list (a repo's
  scan runs). Nested objects collapse into expandable JSON.
- **Insights** — the fifteen reports, grouped by the four audit questions. Each shows which feeds
  it needs and whether they can be called; **Check signals** (index) and **Run these signals**
  (detail) call them and report row counts, so "this report is buildable" is a measurement rather
  than a claim.

## Insights

[src/lib/insights.js](src/lib/insights.js) holds the fifteen use cases from
`Airia-Discover-Insights.pptx`, cross-referenced to feed ids per `mapping.png`. Each entry keeps
the deck's own signal names and maps each to the feeds that supply it, so the mapping is legible
rather than implied.

Readiness is derived from the catalog, not asserted:

| State | Meaning |
|---|---|
| **Ready** | Every signal maps to a `verified: 'live'` endpoint |
| **Partial** | Every signal has a path, but at least one is `documented` and unconfirmed |
| **Blocked** | At least one signal has no endpoint at all — the report can't be built end to end |

As it stands: **4 ready, 7 partial, 4 blocked.**

The four blocked ones are blocked on exactly two missing feeds:

| Missing feed | Blocks |
|---|---|
| **Claude Monitoring** | 01 Shadow AI Coverage Confidence · 10 Per-Person AI Risk Profile |
| **Browser Policy** | 11 Unmet AI Demand · 12 Sanctioned Alternative Conversion |

Browser Policy is the domain lists themselves (block / warn / monitor / redirect), as distinct
from the events they produce. Both reports need it for the same reason: without the lists you
cannot tell a blocked retry from ordinary traffic, and `redirectMappings` is what says where a
redirect points. A HAR of those two pages unblocks four of the fifteen.

### Dashboards

Six insights have live dashboards, each at `/insights/{id}/dashboard` and linked from its
insight page. 01 lives in [CoverageDashboard.jsx](src/pages/CoverageDashboard.jsx) with its
computation in [src/lib/dashboards.js](src/lib/dashboards.js); the rest are in
[src/pages/dash/](src/pages/dash/) on shared plumbing
([useDashboardFeeds](src/lib/useDashboardFeeds.js) for loading,
[DashShell](src/components/DashShell.jsx) for the frame, hand-rolled SVG
[Donut](src/components/Donut.jsx) / [TrendChart](src/components/TrendChart.jsx) — no chart
library).

| Insight | Dashboard | The number that matters |
|---|---|---|
| 01 Coverage Confidence | governed vs ungoverned donut, coverage by surface | ungoverned share (8.1% on demo data) |
| 03 MCP Register | routed vs direct on devices, hoarders, registered tools, in-code | 79% of device MCP configs routed |
| 04 Model Deprecation | spend-weighted dependency, traffic ↔ inventory cross-ref | models in traffic with no registered asset |
| 05 Credential Register | workstation + repository key registers | exposed keys (the burn-down target) |
| 07 Device Watchlist | composite-risk ranking with printed weights, recency bands | keys where no control applies |
| 14 Adoption Curve | cumulative applied rewrites (SVG burn-up), adoption by client | rewrites applied · success rate |

Details worth knowing before extending them:

- **Code-side counts** (secrets, McpServer, ModelReference) come from a chain — repos → latest
  scan run → `/v1/CodeScanner/executions/{id}/statistics`, a bare `{FindingType: count}` map —
  in [src/lib/codescan.js](src/lib/codescan.js), two calls per repo. When the chain returns
  nothing the dashboards show **unknown, not zero**; those are different claims.
- **The device join is on hostName.** Reconcile actions carry `deviceId` values like
  `Ai-LXFGK7Q0XP`, which match the endpoint feed's `hostName` — its own `deviceId` is a
  different (`d-…`) scheme.
- **The endpoint feed is richer than its table columns**: `mcpRoutedServerCount` vs `mcpCount`
  gives routed-vs-direct per device, which is the only per-asset boolean governance split in
  the estate.
- **The watchlist risk weights are printed on the page.** A ranking no one can interrogate is
  an opinion with decimals.
- **Model matching is conservative** (canonicalised containment, both directions), and the page
  says a listed model may be a naming mismatch. Deprecation dates exist in no feed — that
  column of the deck needs an external provider list.

Two rules it follows, because a governance dashboard that flatters is worse than none:

**A count is only a total when the server says so.** Discovery fetches one page, so row counts
are floors. Where a response reports the population it is used and the surface is marked
`sampled`; `/v1/ShadowAiEvents` reports it at `pagination.totalItems` and `/v1/AiAssets` at
`assets.totalCount`, neither of which is where the other feeds put it. The `/analytics/top-apps`
route is aggregated server-side, so those figures are genuinely complete.

**Governed means registered inside Airia.** External Agents are, per the catalog's own wording,
"agents discovered outside Airia" — discovered is not governed, so they sit on the ungoverned
side. Counting them as governed took the ungoverned share from a real 8.1% to a flattering 2.9%.
`displayStatus` would have been the natural field for a secured / not-secured split, but it reads
`Unrevised` on every asset in this tenant, so it carries no signal and is not used.

The donut has a unit selector. **Applications** is the like-for-like view. **Activity** counts
interactions, which is what the estate actually does, but a gateway API request and a browser
page event are not the same unit, so that view carries the caveat on the page rather than
quietly producing a 99.7% that means nothing.

The one number no API supplies is the **denominator**. Coverage is observed ÷ estate, and no
endpoint reports fleet size or licensed users. It is entered in the UI and stored in
localStorage; until it is set, surfaces report observed counts and no percentage.

Sanity check on the computation: from the raw feeds it independently arrives at **6 of 9 devices
enforced** and **~3 browser users**, which are the figures the deck states for this insight.

15 Posture Delta Scorecard is a special case — it depends on the whole catalog, and Discovery
runs the harvest (Run all feeds) but does not persist a baseline to diff against, so the deltas
the deck describes are not computed here.

## How much data comes back

**One page per feed. Discovery does not walk pagination.** Each feed sends its own paging params
(mostly `pageSize=50`) and renders exactly what that one request returned. There is no page-2
fetch, no "load more", no accumulation across runs. The pager under a table walks the rows
already in memory, not the server's pages.

So on the demo tenant:

| Feed | Loaded | Server has |
|---|---|---|
| Token Consumption | 50 | 521,886 |
| Gateway Monitoring | 50 | 110,904 |
| Data Processing | 50 | 62,553 |
| Guardrail violations | 50 | 31,157 all-time |

Where the response reports a `totalCount`, the feed page and the Feeds table now show
`first page of N` beside the row count, so a page never reads as a total. Feeds that return a
root array with no paging (Endpoints, Endpoint Apps, Projects, Constraint Rules) are complete —
the server sends everything. The Cost & Usage rollups are usually complete too, because they
aggregate to tens of rows (41 models, 121 tools) rather than thousands.

**This matters for Insights.** Reports that count things — the credential register, the MCP
register, the delta scorecard — need full extraction, not a 50-row window. **Check signals** and
**Run these signals** answer "does this endpoint return data", not "here is the dataset". Full
extraction means adding a pagination loop that follows `totalCount` / `hasNextPage`, plus
somewhere to persist the harvest; neither exists yet.

## Feed catalog

[src/lib/feeds.js](src/lib/feeds.js) is the single source of truth — the sidebar, catalog, and
tables all read from it. Each entry:

```js
{
  id, name, group, origin, description,
  method: 'GET',
  path: '/v1/security/endpoints',
  query: { pageNumber: 1, pageSize: 50 },  // this feed's own pagination style
  recordsPath: 'items',                    // where the row array sits ('' = root array)
  columns: [{ key, label, type }],         // omit to derive from the response
  verified: 'live' | 'documented' | false,
  host: (baseUrl) => '…',                  // optional: a sibling service host
  drill: {                                 // optional row drill-in
    label: 'Scan runs',
    path: '/v1/CodeScanner/repositories/{id}/executions',
    rowKey: 'id',                          // row field that fills {id}
    query, recordsPath,                    // recordsPath present => child LIST,
  },                                       // absent => single RECORD
  note, sharesEndpointWith,
}
```

`verified` is a three-state:

| Value | Meaning |
|---|---|
| `'live'` | Called successfully against the demo tenant — path, params, and field names confirmed |
| `'documented'` | Path from se-skills `docs/platform/feeds-guide.md`; field names unconfirmed, so columns derive from the first response |
| `false` | No endpoint known — needs a HAR of that page |

**Pagination is not consistent across Airia.** `/v1/Feed/pipelines` uses `pageNumber`/`pageSize`,
`/v1/Feed/policy-violations` uses `limit`/`offset`, and `/v1/AiAssets` capitalises
`PageNumber`/`PageSize`. Each feed carries its own `query`.

`query` may also be a **function**, for feeds that need a window ending "now" — the metrics
rollups (last 30 days) and the MCP request log (last 7). It is evaluated per load, and the feed
page shows the params that were actually sent.

### How the feeds relate

Several feeds are different views of one endpoint. The UI surfaces this on each feed page.

- **Security Violations, DLP Violations, Responsible AI Violations** → all `/v1/Feed/policy-violations`,
  separated by the `violationItemTypeFlags` bitmask (`7816` = all types).
- **The five Inventory feeds** → all `/v1/AiAssets`, separated by `assetsFilter`
  (`InternalAgent` / `ExternalAgent` / `InternalModel` / `InternalTools` / `InternalDataSource`).
- **Browser Events vs Shadow AI Top Apps** → `/v1/ShadowAiEvents` returns `events`;
  its `/analytics/top-apps` route returns `apps`. Different wrapper key, same family.
- **Budget Transactions vs Budget Evaluations** → the same evaluation feed grouped two ways,
  by transaction and by budget.
- **The seven Cost & Usage rollups** → `/metrics/api/v1/Insights/aggregated/{dimension}`, one
  endpoint family with one envelope (`data.items`) and seven grouping dimensions. Each has a
  matching `/totals` for the tenant-wide figure over the same window.
- **Token Consumption vs Cost & Usage** → the same spend data at two grains: the former is the
  row-level ledger (521,886 rows), the latter is it pre-aggregated.

Because that wrapper key shifts with the query, `pick()` falls back to the first array of
objects in the response rather than rendering an empty table.

### Verified live

| Feed | Endpoint | Records at |
|---|---|---|
| Inventory (5) | `/v1/AiAssets?assetsFilter=…` | `assets.items` |
| Endpoints | `/v1/security/endpoints` | root array |
| Endpoint Apps | `/v1/security/local-apps` | root array |
| Endpoint Reconcile Actions | `/v1/security/endpoints/reconcile-actions` | `items` |
| Browser Events | `/v1/ShadowAiEvents` | `events` |
| Shadow AI Top Apps | `/v1/ShadowAiEvents/analytics/top-apps` | `apps` |
| Code Scanner | `/v1/CodeScanner/repositories` | `items` |
| Cloud AI Platform | `/v1/spm/integrations/changes` | `changes` |
| Cloud Sync Runs | `/v1/spm/sync-runs` | `items` |
| Gateway Configuration | `/v1/GatewayConfiguration` | `items` |
| Gateway Monitoring | `/v1/Feed/gateway/v2` | `items` |
| MCP Tools | `/v1/Tools?categories=Mcp` | `items` |
| MCP Request Log | `/api/v1/RequestLog` **(MCP gateway host)** | `items` |
| MCP Gateways | `/api/v1/GatewayConfiguration` **(MCP gateway host)** | root array |
| Token Consumption | `/api/marketplace/v1/AIOperationExecutions` | `items` |
| Data Processing | `/api/marketplace/v1/DataVectorSearchExecutions` | `items` |
| Cost & Usage (7) | `/metrics/api/v1/Insights/aggregated/{dimension}` | `data.items` |
| My Conversations | `/v2/Users/{userId}/Conversations/summaries` | `items` |
| Users | `/v1/Users` | `items` |
| Projects | `/v1/Project/list` | root array |
| Artifacts | `/v1/Artifact` | `items` |

`{userId}` is resolved at load time from `/v1/Profile`.

The gateway and cost feeds came from `gateway and budget.har`. Two things worth knowing about
that capture: `/v1/Feed/gateway/v2` reports a `totalCount` of 110,904 and
`AIOperationExecutions` 521,886, so paging is server-side and the 50-row page is a window, not
the data. And the aggregated `agents` rollup is the one Airia's own UI calls with a `ProjectId`;
Discovery omits it to span the tenant, which is why that one is marked documented rather than
live — the unfiltered call has not been confirmed.

### Documented, not yet called

From `docs/platform/feeds-guide.md`: `/v1/Feed/pipelines` (Agent Executions) ·
`/v1/Conversations/feed` · `/datastore/v1/file_ingestion_logs` ·
`/v1/Feed/policy-violations` ×3 · `/v1/Feed/agent-constraints` · `/v1/spm/agents/directory`

From the **live** swagger (not in the se-skills copy):

| Feed | Endpoint | Records at |
|---|---|---|
| Budget Transactions | `/marketplace/v1/BudgetEvaluationFeed/by-transaction` | `items` |
| Budget Evaluations | `/marketplace/v1/BudgetEvaluationFeed/by-evaluation` | `items` |
| Budget Spend Chart | `/marketplace/v1/BudgetEvaluationFeed/spend-chart` | `buckets` |

The evaluation feeds filter on `startDate`, `endDate`, `messageSource`, `budgetLevel`, `period`,
`result`, `threshold`. The spend chart's response also carries a `summary`
(`spendCharged` / `inWarning` / `blockedAttempted`) that the table does not render.

Found in `docs/api/swagger.yaml` (562 paths) and not in the original HAR:

| Feed | Endpoint | Why it matters |
|---|---|---|
| Audit Log | `/v1/AuditLog/entries` | Who changed what — the actual admin audit trail. Filters on resource type, operation, actor, severity, date. CSV export at `/v1/AuditLog/export/csv` |
| Security Inventory | `/v1/Security/inventory` | SPM entities and code-scanner findings unified in one list |
| Constraint Rules | `/v1/Constraint` | The rules behind the enforcement feed — pair the two to see policy and decisions together |
| Agent Feedback | `/v1/AgentFeedback` | Thumbs-up/down and written feedback on agent responses |
| Cloud Connections | `/v1/spm/connections` | Configured posture-management connections |

Also available but not wired as feeds: `/v1/PipelineExecutionMetrics/{count,latency,error-rate,model/usage}`
for rollups, `/v1/StepExecution/{stepId}` for step-level traces, `/v1/RedTeamingCampaign/*`,
and `/v1/Security/stats`.

### Drill-in routes

| Feed | Row click loads | Kind |
|---|---|---|
| Agent Executions | `/v1/Feed/pipelines/{id}` | record — full step trace, tool call bodies, per-step tokens |
| Audit Log | `/v1/AuditLog/entries/{id}` | record |
| Endpoints | `/v1/security/endpoints/{deviceId}` | record |
| Browser Events | `/v1/ShadowAiEvents/{eventId}` | record |
| Security Inventory | `/v1/Security/inventory/{id}` | record |
| Conversations | `/v1/Conversations/{conversationId}` | record |
| Constraint Rules | `/v1/Constraint/{ruleId}` | record |
| Agent Feedback | `/v1/AgentFeedback/{id}` | record |
| Code Scanner | `/v1/CodeScanner/repositories/{id}/executions` | list — scan runs |
| Cloud Connections | `/v1/spm/connections/{id}/agents` | list |
| Connected AI Apps | `/v1/spm/agents/{id}/components` | list |

A code-scan run drills one level further — `/v1/CodeScanner/executions/{executionId}/findings`
and `/statistics`, plus `/v1/CodeScanner/findings/{findingId}/related` — not yet wired.

### Still needs a HAR

**Browser Policy** · **Claude Monitoring** · **UEBA**

Down from six. Gateway Monitoring and MCP Monitoring were resolved by `gateway and budget.har`
(the latter split into MCP Tools, MCP Request Log, and MCP Gateways). Browser Policy is new —
added deliberately as a gap because two Insights depend on it and silently omitting it would
have made those reports look buildable when they aren't. se-skills flags UEBA as having no
captured API at all.

### Available but not wired

`/v1/PipelinesConfig` (the full agent configuration set — 2.1 MB on the demo tenant) ·
`/v1/Tools/summary?includeGlobal=true` (flat id/name list across projects) ·
`/v1/Feed/gateway/v2/models` (a bare array of the 43 model strings seen in gateway traffic —
useful for model-deprecation work but not a table) ·
`/api/v1/analytics/gateway-activity` on the MCP gateway host (a summary object, not rows) ·
`/metrics/api/v1/Insights/aggregated/*/totals` and `/oldest-event-date`.

### Paths that were wrong, and how they were settled

Seven feeds failed on the first full run. An unauthenticated probe separates the two causes
cleanly: **401 means the path exists and needs auth; 404 means nothing is served there.**

| Feed | Was | Now | Why |
|---|---|---|---|
| MCP Request Log, MCP Gateways | 404 | fixed | Requests were reaching the API host, not the MCP gateway — the proxy `router` trap above |
| Budget ×3 | 404 | `/api/marketplace/v1/…` | The spec publishes `/marketplace/v1/…`, which 404s; the service answers under `/api`, like its sibling execution feeds |
| Audit Log | 400 | dropped `SortBy`/`SortDirection` | The spec declares both as free-form strings, but the server validates the value and rejects `timestamp` |
| Identity Provider | 404 | **not a bug** | See below |

### Identity Provider — the 404 is the answer

`GET /v1/ExternalIdentityProvider` is the right path: it returns 401 unauthenticated (a live
route), and the spec explicitly documents 404 as one of its responses. A 404 with a valid token
means **this tenant has no external IdP configured** — users sign in through Airia's own
Keycloak, so there is no SAML/OIDC federation to report. The feed says that in words rather than
showing a red error.

Separately, Airia's own frontend calls `GET /v1/IdentityProviders` (plural), which 404s and does
not exist anywhere in the spec's 931 paths — a dead path in the UI, confirmed across two HARs.

The real endpoints are:

| Purpose | Endpoint |
|---|---|
| Tenant IdP config (SAML/OIDC) | `GET /v1/ExternalIdentityProvider` — **singular**, returns one object not a list |
| Validate a JWKS URL | `POST /v1/ExternalIdentityProvider/validate-jwks` |
| A user's linked external identities | `GET /v1/Users/{userid}/federatedIdentities` |
| Unlink an external identity | `DELETE /v1/Users/{userId}/external-identities/{identityId}` |
| Keycloak event ingress | `POST /v1/keycloak-webhook` |

Because `/v1/ExternalIdentityProvider` returns a single config object rather than rows, that
feed is marked `singleton: true` and renders as one row instead of an empty table. The more
useful day-to-day view is the new **Users** feed (`/v1/Users`), where drilling a row shows that
user's federated identities.

**To add one:** browse the page in Airia with DevTools recording, export a HAR, find the
`demo.api.airia.ai` request, and fill in `path` / `query` / `recordsPath`. Leave `columns` off
and the table will derive them, then pin the ones you want.

## Layout

| Path | What |
|---|---|
| `src/App.jsx` | Shell: top bar, sidebar, mobile drawer, content area |
| `src/components/Sidebar.jsx` | **Feeds** and **Insights** (both expandable trees) and **Settings** |
| `src/lib/feeds.js` | Feed catalog — endpoints, columns, relationships |
| `src/lib/insights.js` | The fifteen use cases, mapped to feed ids |
| `src/lib/airia.js` | API client (`airiaFetch`, `loadFeed`, `loadAllFeeds`, `testToken`, `pick`) |
| `src/lib/connection.js` | Token storage, `normalizeToken`, `tokenStatus`, `useConnection` |
| `src/pages/Feeds.jsx` | Catalog with verification status |
| `src/pages/FeedDetail.jsx` | Live table per feed |
| `src/pages/Insights.jsx` | The fifteen reports by audit question |
| `src/pages/InsightDetail.jsx` | One report: signals, methodology, readiness |
| `src/pages/Settings.jsx` | Airia connection |

## Security

The bearer token is kept in `localStorage`, readable by any script on the page, and is sent
from the browser. Acceptable for local development only. Before deploying, move the token
server-side and proxy Airia calls so it never reaches the browser — the `/airia` proxy is
already the right shape; it just needs to inject the token itself rather than forward one from
the client. Better still, have it perform the refresh-token grant so sessions outlive 5 minutes.
