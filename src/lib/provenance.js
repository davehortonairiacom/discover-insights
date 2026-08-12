// Where every number on the Insights Beta dashboards comes from.
//
// This is the single source of truth for two consumers:
//   1. the ⓘ tooltips beside each panel (components/Provenance.jsx)
//   2. docs/insights-beta-methodology.md (scripts/generate-methodology.mjs)
//
// It is deliberately a plain data module with no imports, so the Node generator
// can read it without a bundler. Keep it that way.
//
// Fill in what is TRUE, not what would be tidy. A panel resting on a fuzzy join
// or a 50-row page says so here, because that is the whole point of the file.

/* ------------------------------- match rules ------------------------------- */

// Airia's feeds share almost no identifiers. Every cross-feed combination is
// therefore one of three match rules, none of which is a key lookup. Naming
// them once means the tooltip, the document and this file agree on the wording —
// and makes visible how often the same fragile rule is relied on.
export const RULES = {
  exact: 'exact string equality',
  substring: 'normalised substring (lowercase, strip non-alphanumerics, then substring either way)',
  wholeRow: 'whole-row string search (JSON.stringify, then a word-bounded name regex or a domain substring)',
  serverFilter: 'server-side filter (the join is pushed to the API instead of being done here)',
}

const WHY_NO_KEY = 'No feed carries a shared application identifier, so the app estate can only be tied together by name.'
const WHY_NO_USER_KEY = 'The violation feeds declare no columns, so the user can only be found by shape, not by field.'

// Reusable joins, because the same rules recur across nearly every dashboard.
const J = {
  appToEndpoint: (left = 'shadow-ai-top-apps.sourceApplication') => ({
    left, right: 'endpoint-apps.name', how: RULES.substring,
    why: `${WHY_NO_KEY} A short name over-matches: “Claude” also matches “claude-code-mcp”.`,
  }),
  appToGrant: (left = 'shadow-ai-top-apps.sourceApplication') => ({
    left, right: 'cloud-ai-platform (whole row, isAIService only)', how: RULES.wholeRow,
    why: 'The grant feed names apps in the provider’s vocabulary, not the browser’s.',
  }),
  appToViolation: (feed) => ({
    left: `${feed} (whole row)`, right: 'app name or resolved domain', how: RULES.wholeRow,
    why: 'The violation feeds carry no application field at all, so the app is inferred from any string on the row.',
  }),
  appToEvents: () => ({
    left: 'shadow-ai-top-apps.sourceApplication', right: 'browser-events.sourceApplication', how: RULES.exact,
    why: 'Both are produced by the same extension, so the names do agree here.',
  }),
  userToDirectory: (left = 'browser-events.userEmail') => ({
    left, right: 'users.email', how: RULES.exact,
    why: 'Anyone outside the single 50-row directory page resolves to no name and no identity flags.',
  }),
  grantToUser: () => ({
    left: 'cloud-ai-platform.userIdentifier', right: 'browser-events.userEmail', how: RULES.exact,
    why: 'Assumed to be an email. A GUID or UPN silently creates a second, phantom identity instead of merging.',
  }),
  violationToUser: (feed) => ({
    left: `${feed} (whole row)`, right: 'an email-shaped string', how: RULES.wholeRow,
    why: WHY_NO_USER_KEY,
  }),
  costUserToDirectory: () => ({
    left: 'cost-users.userId (GUID)', right: 'users.id', how: RULES.exact,
    why: 'The cost rollups key on GUID only; the feed’s own note prescribes this join. Unresolved rows display a raw GUID.',
  }),
  callToTool: () => ({
    left: 'mcp-request-log.assetName', right: 'mcp-tools.name', how: RULES.substring,
    why: 'The tool registry and the request log live on different hosts with no shared id.',
  }),
  appToIcon: () => ({
    left: 'app name', right: 'browser-events.domain', how: `${RULES.exact}, latest timestamp wins; then a 15-entry built-in domain table by ${RULES.substring}`,
    why: 'The resolved domain is then the right-hand side of the violation and grant joins, so a wrong favicon guess also mis-attributes findings.',
  }),
}

/* --------------------------------- caveats -------------------------------- */

const C = {
  page: (n = 50) => `One page only — the feed is fetched at ${n} rows and never paginated. Counts are floors, not populations.`,
  serverTotal: 'The headline uses the server-reported total, so it is a population rather than a page count.',
  mixedScope: 'This card mixes scopes: the headline is a server total while the chart beside it is computed from the loaded page, so the trend is not the trend of the headline.',
  documented: 'The feed is `documented`, not `live` — its response has never been confirmed, so the field names are inferred and read defensively.',
  violationTriple: 'The three violation ids are ONE endpoint with one identical bitmask query (`violationItemTypeFlags: 7816`), so they return the same rows. Counts here are deduplicated by row id; anything that concatenates them without deduplicating triples.',
  topApps: 'The app universe is capped at the 20 rows `shadow-ai-top-apps` returns (`limit: 20`), so an app outside the top 20 by events does not exist on this page.',
  local: 'Depends on browser-local state. It is an annotation of intent, not tenant state, and it is lost when the browser store is cleared.',
  window7: 'The MCP request log is fixed to a 7-day window on a different host (`{tenant}.mcp-gateway.airia.ai`) and capped at 50 calls.',
  window30: 'The cost rollups are fixed to a 30-day window, sorted server-side by cost, and capped at 50 rows — a cheap outlier outside the top 50 is invisible.',
  changeLog: '`cloud-ai-platform` is a change log (`/v1/spm/integrations/changes`), so a row is a grant or scope *event*, not a currently-held token.',
  noBaseline: 'No feed stores a previous period, so nothing here can be trended without the locally-kept posture history.',
}

// Which component of a dashboard the /beta roll-up tile re-derives.
//
// betaRollup's whole design rule is that a tile never gets a private definition
// of a number — it recomputes the dashboard's own headline from the same feeds by
// the same rule. So the honest provenance for a tile IS the target dashboard's
// component, and pointing at it keeps one description rather than two that can
// drift. Where the headline rests on a shared derivation (the estate, the profile
// set, the derived queue) the tile points at that, because it is the thing that
// lists the feeds and the joins.
export const ROLLUP_MIRRORS = {
  'ai-discovery': 'kpi-apps-discovered',
  'exec-adoption': 'kpi-active-users-30d',
  'exec-governance': 'kpi-former-accounts',
  'user-risk': 'profiles',
  'shadow-governed': 'estate',
  'privacy-exposure': 'kpi-dlp-violations',
  'platform-mcp': 'kpi-gateway-routed',
  'finops-spend': 'kpi-model-spend',
  remediation: 'derivation',
}

/* ------------------------------- the model -------------------------------- */

export const PROVENANCE = {
  /* ===================== The Insights Beta index ===================== */
  // Worth stating plainly: most of this page reads no feed at all. The coverage
  // band is what the catalog declares about ITSELF — how much of the
  // competitor's surface this rebuild claims to cover — and is therefore an
  // assertion by the people who wrote the catalog, not an observation of a
  // tenant. Only the persona roll-up tiles read live data.
  'beta-index': {
    note: 'Two different kinds of number share this page. The band at the top is self-description: it counts the widget statuses declared in src/lib/insightsBeta.js, so it changes only when someone edits that file. The persona tiles beneath it are live, and each re-derives its headline from the same feeds and by the same rule as the dashboard it links to.',
    components: [
      {
        key: 'kpi-widgets-rebuilt', name: 'Their widgets, rebuilt',
        sources: [{ path: 'src/lib/insightsBeta.js', fields: ['BETA[].widgets[].status'], note: 'Hand-declared per widget: live (buildable), partial, or gap.' }],
        what: 'How much of the competitor’s surface this rebuild covers.',
        reads: [],
        derivation: 'Every widget declared across the nine beta dashboards, bucketed by its status: buildable, partial, or gap. The ring centre is the buildable share. Clicking a slice filters the widget-by-widget mapping at the foot of the page.',
        joins: [],
        local: ['Not from a feed at all. These are the statuses hand-declared in src/lib/insightsBeta.js — a claim about what Airia can supply, reviewed by a person, not measured from a tenant.'],
        caveats: ['A status is only as current as the last time someone revisited the catalog. A feed gaining a field does not update this automatically.'],
      },
      {
        key: 'kpi-dashboards', name: 'Dashboards',
        sources: [
          { path: 'src/lib/insightsBeta.js', fields: ['BETA[].feeds'], note: 'Which feeds each dashboard declares it reads.' },
          { path: 'src/lib/feeds.js', fields: ['FEEDS[].verified'], note: 'Whether each endpoint’s response has been confirmed against a tenant.' },
        ],
        what: 'How many beta dashboards exist, and how many rest entirely on live-verified feeds.',
        reads: [],
        derivation: 'Count of catalog entries, split by whether every feed the dashboard reads is marked `live` in the feed catalog.',
        joins: [],
        local: ['Derived from the catalog’s own declarations, not from a tenant.'],
        caveats: ['“All feeds live” means the endpoints have been confirmed to respond — not that this tenant returns rows for them.'],
      },
      {
        key: 'kpi-feeds-behind', name: 'Feeds behind them',
        sources: [{ path: 'src/lib/feeds.js', fields: ['FEEDS[].verified'], note: 'Whether each endpoint’s response has been confirmed against a tenant.' }],
        what: 'The union of feeds the nine dashboards read, split by verification state.',
        reads: [],
        derivation: 'Distinct feed ids across all beta dashboards, split into `live` versus `documented` using the feed catalog.',
        joins: [],
        local: ['Read from the feed catalog rather than from a tenant.'],
        caveats: ['`documented` means the endpoint exists in Airia’s spec but its response has never been confirmed, so any number resting on one is provisional.'],
      },
      {
        key: 'kpi-declared-gaps', name: 'Declared gaps',
        sources: [{ path: 'src/lib/insightsBeta.js', fields: ['BETA[].widgets[].status'], note: 'Hand-declared per widget: live (buildable), partial, or gap.' }],
        what: 'Widgets that no Airia feed can supply, per dashboard.',
        reads: [],
        derivation: 'Widgets with status `gap`, counted per dashboard and ranked. Clicking a bar filters the mapping below to that dashboard.',
        joins: [],
        local: ['A declaration, not a measurement.'],
        caveats: ['A gap records that nothing in the catalog supplies the widget — see Appendix B of the methodology document for the fields that exist nowhere.'],
      },
      {
        key: 'panel-coverage-by-dashboard', name: 'Rebuild coverage by dashboard',
        sources: [{ path: 'src/lib/insightsBeta.js', fields: ['BETA[].widgets[].status'], note: 'Hand-declared per widget: live (buildable), partial, or gap.' }],
        what: 'Each dashboard’s composition of buildable, partial and gap widgets.',
        reads: [],
        derivation: 'Per dashboard, its widgets bucketed by status. Bar length encodes the widget total, so a screen carrying eleven widgets draws longer than one carrying four.',
        joins: [],
        local: ['Catalog declarations only.'],
        caveats: ['Bar length is widget count, which is a measure of how much was attempted rather than of how much matters.'],
      },
      {
        key: 'persona-rollup', name: 'Persona roll-up tiles',
        what: 'One live headline number per dashboard, grouped by the persona it serves.',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'uniqueUserCount', 'eventCount'] },
          { feed: 'browser-events', fields: ['userEmail', 'sourceApplication', 'actionTaken', 'timestamp'] },
          { feed: 'users', fields: ['email', 'isActive'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier'] },
          { feed: 'dlp-violations', fields: ['(whole row)'] },
          { feed: 'mcp-tools', fields: ['routeThroughACC'] },
          { feed: 'cost-models', fields: ['totalCost'] },
          { feed: 'cost-users', fields: ['(server total)'] },
        ],
        derivation: 'Each tile re-derives its number from the same feeds and by the same rule as the dashboard it links to — the governed share and the remediation queue reuse the shared primitives rather than re-implementing them, so a tile and its page cannot disagree.',
        joins: [J.appToEvents(), J.appToEndpoint(), J.appToGrant(), J.userToDirectory()],
        local: ['The governed-share and remediation tiles read the browser-local sanction register and remediation statuses, so two people can see different numbers on the same tenant.'],
        caveats: [C.violationTriple, C.topApps, 'A tile shows an em-dash rather than a zero until the feed behind it answers — the two are different claims.'],
      },
    ],
  },

  /* ===================== AI App Discovery ===================== */
  'ai-discovery': {
    note: 'The inventory is a merge of three surfaces keyed on application *name*. Every app in it has Browser by construction, because the top-apps aggregation that seeds it is browser-derived — an app seen only by the endpoint agent cannot appear here at all.',
    components: [
      {
        key: 'kpi-apps-discovered', name: 'AI apps discovered',
        what: 'How many distinct AI applications the estate is running.',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'uniqueUserCount', 'eventCount'], note: 'Server-side aggregate; the row count is the headline.' },
          { feed: 'browser-events', fields: ['timestamp'], note: 'Earliest timestamp per app gives first-seen, which drives the sparkline and the “new this week” line.' },
        ],
        derivation: 'Row count of the top-apps aggregation. The sparkline is the running total of first sightings per day; the sub-line counts apps first seen within 7 days, but only claims a surge when the loaded window is longer than a week and some of the population predates it.',
        joins: [J.appToEvents()],
        caveats: [C.topApps, 'First-seen can only be as old as the loaded event page, so an app older than the window reads as arriving at the window edge.'],
      },
      {
        key: 'kpi-people-seen', name: 'People seen using AI',
        what: 'Distinct identities the surfaces observed touching AI.',
        reads: [
          { feed: 'browser-events', fields: ['userEmail', 'timestamp', 'sourceApplication', 'actionTaken'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier'] },
        ],
        derivation: 'Distinct userEmail on the loaded event page, unioned with the userIdentifier of AI-service grants.',
        joins: [J.grantToUser()],
        caveats: [C.page(), 'A page count, not a server distinct-user count — so it can read far below the per-app user totals beside it, which are server aggregates.', C.changeLog],
      },
      {
        key: 'kpi-browser-events', name: 'Browser events',
        what: 'Volume of AI activity the extension captured.',
        reads: [{ feed: 'browser-events', fields: ['timestamp'], note: 'Headline uses the server-reported total; the bars and the ± % use the loaded page.' }],
        derivation: 'Headline is the server total. The 14 bars are per-day counts from the page. The delta compares the last 7 day-buckets with the 7 before them, and reads “window too short to compare” when fewer than 4 buckets exist or the prior period is empty.',
        joins: [],
        caveats: [C.serverTotal, C.mixedScope],
      },
      {
        key: 'kpi-oauth-grants', name: 'OAuth grants to AI',
        what: 'AI services holding a token into corporate data.',
        reads: [{ feed: 'cloud-ai-platform', fields: ['isAIService', 'appName'] }],
        derivation: 'Headline counts distinct appName among AI-service rows; the ring counts rows split by isAIService.',
        joins: [J.appToGrant()],
        caveats: [C.changeLog, 'Two units on one card: the headline is distinct app names, the ring is row counts.', C.page()],
      },
      {
        key: 'kpi-traffic-actions', name: 'Traffic actions',
        what: 'What the extension did with the traffic it saw.',
        reads: [{ feed: 'browser-events', fields: ['actionTaken'] }],
        derivation: 'Rows counted per distinct actionTaken, null becoming “Unknown”. The ring centre is the page row count.',
        joins: [],
        caveats: [C.page(), 'The ring centre is deliberately the page count, so it disagrees with the server total on the Browser events card beside it.', 'Only the top three actions appear in the legend; any fourth is in the ring but unlabelled.'],
      },
      {
        key: 'kpi-agents', name: 'Agents',
        what: 'Agents registered inside Airia against those discovered outside it.',
        reads: [
          { feed: 'inventory-agents', fields: ['(server total only)'] },
          { feed: 'inventory-external-agents', fields: ['(server total only)'] },
        ],
        derivation: 'Two server-reported totals from /v1/AiAssets split by assetsFilter. No row fields are read.',
        joins: [],
        caveats: ['Unrelated to the browser-discovered inventory on the rest of the page — nothing joins AiAssets agents to observed apps.'],
      },
      {
        key: 'dist-discovery-method', name: 'Apps by discovery method',
        what: 'How much of the estate rests on a single sensor.',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication'] },
          { feed: 'endpoint-apps', fields: ['name'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'appName'] },
        ],
        derivation: 'Each app is bucketed into Browser only / +Endpoint / +OAuth / all three. Clicking a slice filters the inventory table.',
        joins: [J.appToEndpoint(), J.appToGrant()],
        caveats: [`This chart IS an artefact of two fuzzy joins: every ${RULES.substring} miss inflates “Browser only”.`, 'There is no Endpoint-only or OAuth-only bucket, because Browser is assumed for every row by construction.'],
      },
      {
        key: 'dist-risk-band', name: 'Apps by risk band',
        what: 'The estate scored by the same rule the per-app report prints.',
        reads: [
          { feed: 'browser-events', fields: ['sourceApplication', 'actionTaken'], note: 'Blocked share of the loaded page.' },
          { feed: 'dlp-violations', fields: ['(whole row)'] },
          { feed: 'security-violations', fields: ['(whole row)'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService'] },
          { feed: 'endpoint-apps', fields: ['securityScore', 'name'] },
        ],
        derivation: '100 minus: blocked-traffic share (max 40), DLP violations 5 each (max 25), security violations 5 each (max 15), any OAuth grant (flat 10), endpoint grade (A 0 / B 5 / C 10 / else 20). Bands: Critical <40, High 40–59, Medium 60–79, Low 80+.',
        joins: [J.appToEndpoint(), J.appToGrant(), J.appToViolation('dlp-violations'), J.appToViolation('security-violations'), J.appToEvents()],
        caveats: [
          C.violationTriple,
          'KNOWN ISSUE: because DLP and Security are the same rows, a matching violation is deducted twice — once as DLP (−5) and once as Security (−5). Splitting them needs either a confirmed per-type bitmask or a type field on the row.',
          'A violation feed that errors contributes 0 points, which flatters the app, while the tooltip still reads “feed unavailable”.',
          'Blocked share is computed over the loaded page, not over the server-aggregated event count.',
          C.documented,
        ],
      },
      {
        key: 'dist-app-categories', name: 'Top app categories',
        what: 'What kind of tools the estate is running.',
        reads: [{ feed: 'endpoint-apps', fields: ['type', 'provider', 'name'] }],
        derivation: 'Category is endpoint type, falling back to provider, else “Uncategorised”. Top 6 buckets shown.',
        joins: [J.appToEndpoint()],
        caveats: ['Every endpoint match miss lands in “Uncategorised”, so that bucket measures join failure as much as missing metadata. Airia carries no category of its own.', 'Categories beyond the top 6 are dropped from the chart and from the available filter values.'],
      },
      {
        key: 'dist-user-activity', name: 'Users by activity level',
        what: 'How concentrated AI use is across people.',
        reads: [
          { feed: 'browser-events', fields: ['userEmail', 'sourceApplication'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier'] },
        ],
        derivation: 'Each identity is banded by distinct apps touched: High 11+, Medium 4–10, Low 1–3. Clicking a slice filters and switches to the Users tab.',
        joins: [J.grantToUser()],
        caveats: [C.page(), 'Apps-per-user is bounded by the loaded event page, so the bands are systematically low.', 'Grant-only identities have zero apps and fall into Low.'],
      },
      {
        key: 'table-inventory-apps', name: 'Inventory — Apps tab',
        what: 'The merged app inventory, one row per observed application.',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'uniqueUserCount', 'eventCount'] },
          { feed: 'browser-events', fields: ['sourceApplication', 'timestamp', 'actionTaken', 'domain'] },
          { feed: 'endpoint-apps', fields: ['name', 'type', 'provider', 'securityScore'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'appName'] },
          { feed: 'dlp-violations', fields: ['(whole row)'] },
          { feed: 'security-violations', fields: ['(whole row)'] },
        ],
        derivation: 'One row per top-apps row, filtered by the active cross-filter and the search box, sorted by users desc.',
        joins: [J.appToEvents(), J.appToEndpoint(), J.appToGrant(), J.appToIcon()],
        caveats: ['Per row, users and events are server aggregates while blocked, last-seen and the action chip are page-sample — different scopes in one row.', 'The Action column is a substitute for a sanction state, because no discovered-app feed carries one.', C.topApps],
      },
      {
        key: 'table-inventory-users', name: 'Inventory — Users tab',
        what: 'Everyone the surfaces saw, and what each touches.',
        reads: [
          { feed: 'browser-events', fields: ['userEmail', 'sourceApplication', 'timestamp', 'actionTaken', 'domain'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier', 'appName'] },
          { feed: 'users', fields: ['email', 'firstName', 'lastName', 'isActive'] },
        ],
        derivation: 'Identities from events and AI grants, ordered by event count. App icons cap at 6 with a +N overflow.',
        joins: [J.userToDirectory(), J.grantToUser(), J.appToIcon()],
        caveats: [C.page(), 'A user outside the loaded directory page renders as a raw email with no name and no deactivated flag.'],
      },
      {
        key: 'panel-gateway-country', name: 'Gateway requests by country',
        what: 'Where gateway traffic originates.',
        reads: [{ feed: 'gateway-monitoring', fields: ['countryCode'] }],
        derivation: 'Rows counted per country code, top 6.',
        joins: [],
        caveats: [
          'This panel has no relationship to the inventory above it, and says so. It describes gateway traffic, not the browser users.',
          'Browser events carry no IP or geography, and no feed in the catalog has latitude or longitude — so per-user location cannot be shown and there is no map to draw.',
          'A page of the most recent 50 gateway requests, so it is “the last 50 calls”, not a country distribution.',
        ],
      },
      {
        key: 'strip-oauth-apps', name: 'OAuth-connected AI apps',
        what: 'The grant names themselves, deliberately unjoined.',
        reads: [{ feed: 'cloud-ai-platform', fields: ['isAIService', 'appName'] }],
        derivation: 'One chip per distinct appName among AI-service rows.',
        joins: [],
        caveats: ['These are the provider’s app names and may match no observed sourceApplication — shown raw so the mismatch is visible.', C.changeLog],
      },
    ],
  },

  /* ===================== Executive · AI Adoption ===================== */
  'exec-adoption': {
    note: 'The only dashboard with a genuine server-side daily series behind it. Everything else here is a 30-day rollup or a single page.',
    components: [
      {
        key: 'kpi-apps-observed', name: 'AI apps observed',
        reads: [{ feed: 'shadow-ai-top-apps', fields: ['sourceApplication'] }],
        derivation: 'Row count of the top-apps page.',
        joins: [],
        caveats: [C.topApps],
      },
      {
        key: 'kpi-ai-agents', name: 'AI agents',
        reads: [
          { feed: 'inventory-agents', fields: ['(server total)'] },
          { feed: 'inventory-external-agents', fields: ['(server total)'] },
        ],
        derivation: 'The two server totals summed; the sub-line prints them separately.',
        joins: [],
        caveats: ['A failed feed reads as zero while the tile still renders — only both failing shows an em-dash.'],
      },
      {
        key: 'kpi-models-in-traffic', name: 'Models in traffic',
        reads: [{ feed: 'gateway-monitoring', fields: ['requestModel'] }],
        derivation: 'Distinct requestModel on the loaded page.',
        joins: [],
        caveats: ['A page-window undercount, acknowledged in the tile hint: the sibling /v1/Feed/gateway/v2/models endpoint reports the full model list and is not called.'],
      },
      {
        key: 'kpi-active-users-30d', name: 'Active AI users, 30d',
        reads: [
          { feed: 'cost-users', fields: ['(server total)'] },
          { feed: 'users', fields: ['(server total)'] },
        ],
        derivation: 'Server-reported count of users with executions in the 30-day window, shown against directory size.',
        joins: [{ left: 'cost-users (population)', right: 'users (population)', how: 'no join — two populations printed as a ratio', why: 'Nothing relates the two id spaces at the population level; the ratio is indicative only.' }],
        caveats: [C.window30, 'KNOWN ISSUE: the “(first page)” suffix on the directory denominator is inverted — it appears when the result is NOT a sample.'],
      },
      {
        key: 'panel-top-apps', name: 'Top AI apps',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'uniqueUserCount'] },
          { feed: 'users', fields: ['(server total)'] },
          { feed: 'browser-events', fields: ['sourceApplication', 'domain', 'timestamp'] },
        ],
        derivation: 'Top 10 apps by unique users; penetration is unique users over the directory total.',
        joins: [J.appToIcon(), { left: 'shadow-ai-top-apps.uniqueUserCount', right: 'users (total)', how: 'no join — a ratio of two populations', why: 'Extension-observed users and directory users are not the same universe, so the percentage can overstate real penetration.' }],
        caveats: [C.topApps],
      },
      {
        key: 'panel-agentic-platforms', name: 'Agentic platforms',
        reads: [
          { feed: 'inventory-agents', fields: ['provider'] },
          { feed: 'inventory-external-agents', fields: ['provider'] },
        ],
        derivation: 'Both feeds concatenated and bucketed by provider, top 10. Shares are of the loaded rows, and the footer prints the population beside them.',
        joins: [{ left: 'inventory-agents.provider', right: 'inventory-external-agents.provider', how: `${RULES.exact} (case-sensitive, unnormalised)`, why: 'Grouping key is free text, so “OpenAI” and “openai” would split.' }],
        caveats: [C.page(), 'Shares are of ≤100 concatenated rows, not of the population.'],
      },
      {
        key: 'panel-adoption-over-time', name: 'AI adoption over time',
        what: 'The one genuine daily series in the beta.',
        reads: [{ feed: 'browser-events', fields: ['timestamp'], note: 'Fallback only, when the server series is unavailable.' }],
        derivation: 'Prefers the server-side daily series. Falling back to browser-events, it plots a running index over the loaded page — a cumulative count of the page, not a daily rate.',
        joins: [],
        extra: [{ url: 'GET /v1/ShadowAiEvents/analytics/usage-over-time', supplies: 'dataPoints[] with date, eventCount, uniqueUsers — a real per-day series, verified by probe. Off-catalog, so it has no verified flag or declared columns.' }],
        caveats: ['The fallback path is a single page and is labelled as “the honest window, not a history”.'],
      },
      {
        key: 'panel-busiest-agents', name: 'Busiest agents, 30d',
        reads: [{ feed: 'cost-agents', fields: ['agentName', 'totalExecutions', 'successRate'] }],
        derivation: 'Top 8 by executions; a 0% success rate renders red.',
        joins: [],
        caveats: [C.documented, 'Discovery omits the ProjectId filter Airia’s own UI sends, so the tenant-wide call is unconfirmed.', C.window30],
      },
      {
        key: 'panel-adoption-by-user', name: 'Adoption by user',
        reads: [
          { feed: 'cost-users', fields: ['userId', 'totalExecutions', 'uniqueAgents'] },
          { feed: 'users', fields: ['id', 'email'] },
        ],
        derivation: 'Top 8 identities by executions in the 30-day rollup.',
        joins: [J.costUserToDirectory()],
        caveats: [C.window30, 'The label degrades silently to a raw GUID when the directory page does not contain that user.', 'No feed carries a department, so identity is the finest available cut.'],
      },
    ],
  },

  /* ===================== Executive · Governance & Risk ===================== */
  'exec-governance': {
    components: [
      {
        key: 'kpi-former-accounts', name: 'Former accounts',
        reads: [{ feed: 'users', fields: ['isActive'] }],
        derivation: 'Directory rows with isActive strictly false.',
        joins: [],
        caveats: [C.page(), 'Airia sees its own directory, not downstream SaaS offboarding.'],
      },
      {
        key: 'kpi-inactive-admins', name: 'Inactive admins',
        reads: [{ feed: 'users', fields: ['roles', 'lastLogin'] }],
        derivation: 'Admins whose last login is older than 30 days, or absent. Admin is decided by testing /admin/i against the serialised roles value.',
        joins: [{ left: 'users.roles', right: '/admin/i', how: 'regex over JSON.stringify(roles)', why: 'The roles shape is not guaranteed, so the test is over the whole serialised value — which would also match a role named “non-admin”.' }],
        caveats: [C.page(), 'An unparseable lastLogin is bucketed as inactive.'],
      },
      {
        key: 'kpi-never-logged-in', name: 'Never logged in',
        reads: [{ feed: 'users', fields: ['lastLogin'] }],
        derivation: 'Directory rows with no lastLogin.',
        joins: [],
        caveats: [C.page(), 'Overlaps “Inactive admins” — an admin who never logged in is counted in both.'],
      },
      {
        key: 'kpi-high-risk-agents', name: 'High-risk agents',
        reads: [{ feed: 'cost-agents', fields: ['totalExecutions', 'successRate'] }],
        derivation: 'Agents with executions and a success rate of exactly 0. A missing success rate defaults to 100 and is excluded.',
        joins: [],
        caveats: [C.documented, C.window30, 'The page is sorted by cost, so a failing-but-cheap agent outside the top 50 is invisible.'],
      },
      {
        key: 'kpi-ungoverned-agents', name: 'Ungoverned agents',
        reads: [{ feed: 'inventory-external-agents', fields: ['(server total)'] }],
        derivation: 'Server total of ExternalAgent assets, on the catalog’s own definition that discovered-outside-Airia is not governed.',
        joins: [],
        caveats: ['A definitional assumption rather than an observation, stated in the tile hint.'],
      },
      {
        key: 'panel-inactive-admins', name: 'Inactive admins — list',
        reads: [{ feed: 'users', fields: ['email', 'roles', 'lastLogin'] }],
        derivation: 'Same predicate as the KPI, top 8, with days-since-login on each row.',
        joins: [],
        caveats: [C.page(), '/v1/Users carries no MFA field — that lives in Keycloak admin, which no captured feed exposes.'],
      },
      {
        key: 'panel-high-risk-agents', name: 'High-risk agents — list',
        reads: [{ feed: 'cost-agents', fields: ['agentName', 'totalExecutions'] }],
        derivation: 'The zero-success set ranked by executions, top 8.',
        joins: [],
        caveats: [C.documented, 'Permission scopes and owners are not in any list feed, so this scores behaviour instead.'],
      },
      {
        key: 'panel-policy-vs-violations', name: 'Policy set vs violations',
        what: 'Rules enforced, beside what each violation feed returned.',
        reads: [
          { feed: 'constraint-rules', fields: ['(row count)'] },
          { feed: 'security-violations', fields: ['(count / server total)'] },
          { feed: 'dlp-violations', fields: ['(count / server total)'] },
          { feed: 'responsible-ai-violations', fields: ['(count / server total)'] },
          { feed: 'agent-constraint-enforcement', fields: ['(count / server total)'] },
        ],
        derivation: 'Five independent counts placed side by side. No arithmetic relates them.',
        joins: [{ left: 'constraint-rules row', right: 'a violation row', how: 'NO JOIN EXISTS', why: 'Nothing keys a rule to the violation it produced, so this panel is a juxtaposition and not a pass-rate.' }],
        caveats: [
          C.documented,
          C.violationTriple + ' Here that means the three violation tiles will show the SAME number against a live tenant.',
          'constraint-rules is fetched at 50 rows with no total, so a larger rule set reads short.',
          'agent-constraint-enforcement returns `details` as a JSON string, which is never parsed.',
          'No compliance-framework mapping (CIS/HIPAA/SOC 2) exists in any feed.',
        ],
      },
    ],
  },

  /* ===================== Security · User Risk ===================== */
  'user-risk': {
    note: 'Every widget reads one profile set, keyed on a raw case-sensitive email string. `cost-users` is requested by this page but never read.',
    components: [
      {
        key: 'profiles', name: 'Identity profiles (shared by every panel)',
        what: 'One profile per identity the estate saw, assembled from four feeds plus the directory.',
        reads: [
          { feed: 'browser-events', fields: ['userEmail', 'actionTaken', 'sourceApplication', 'timestamp'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier'] },
          { feed: 'dlp-violations', fields: ['(whole row)'] },
          { feed: 'security-violations', fields: ['(whole row)'] },
          { feed: 'responsible-ai-violations', fields: ['(whole row)'] },
          { feed: 'users', fields: ['email', 'firstName', 'lastName', 'isActive', 'roles', 'lastLogin'] },
        ],
        derivation: 'Events give counts, blocked counts, apps touched and last-seen; AI grants increment a grant count; each violation naming the identity increments findings; the directory adds names and the deactivated / stale-admin flags.',
        joins: [J.userToDirectory(), J.grantToUser(), J.violationToUser('dlp-violations'), J.violationToUser('security-violations'), J.violationToUser('responsible-ai-violations')],
        caveats: [C.page(), C.violationTriple, 'Keys are raw email strings with no normalisation, so a case or domain difference creates two identities.'],
      },
      {
        key: 'risk-score', name: 'Risk score (additive points)',
        what: 'A ranking aid, not a measurement — its own gap note says so.',
        reads: [
          { feed: 'dlp-violations', fields: ['(whole row)'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier'] },
          { feed: 'browser-events', fields: ['actionTaken', 'sourceApplication'] },
          { feed: 'users', fields: ['isActive', 'roles', 'lastLogin'] },
        ],
        derivation: 'Additive: violations ×12 (max 36) · OAuth grants ×8 (max 16) · blocked events ×3 (max 15) · deactivated-but-active flat 25 · inactive admin flat 10 · 5-or-more apps flat 5. Total clamped to 100. Tiers: High ≥50, Elevated ≥25, else Low.',
        joins: [],
        caveats: ['The maximum attainable is 107, so the clamp at 100 is reachable and compresses the top of the range.', 'Violations are triple-counted against a live tenant, so the violations factor saturates at one real finding rather than three.'],
      },
      {
        key: 'kpi-identities', name: 'Identities in the AI estate',
        reads: [{ feed: 'browser-events', fields: ['userEmail'] }, { feed: 'cloud-ai-platform', fields: ['userIdentifier'] }],
        derivation: 'Count of profiles.',
        joins: [],
        caveats: ['No feed-presence gate, so this renders 0 rather than an em-dash before data arrives.', 'Violation-only identities also create profiles, despite the sub-label saying “events or grants”.'],
      },
      {
        key: 'kpi-high-risk', name: 'High risk',
        reads: [{ feed: 'dlp-violations', fields: ['(whole row)'] }, { feed: 'users', fields: ['isActive', 'roles'] }],
        derivation: 'Profiles scoring 50 or more.',
        joins: [],
        caveats: ['Inherits every caveat of the score.'],
      },
      {
        key: 'kpi-former-employee-activity', name: 'Former-employee activity',
        reads: [{ feed: 'users', fields: ['isActive'] }, { feed: 'browser-events', fields: ['userEmail'] }],
        derivation: 'Profiles whose directory record is inactive and which still have events.',
        joins: [J.userToDirectory()],
        caveats: [C.page(), 'The sub-line says traffic “after deactivation”, but no timestamp is compared against a deactivation date — no feed carries one.'],
      },
      {
        key: 'kpi-oauth-holders', name: 'OAuth token holders',
        reads: [{ feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier'] }],
        derivation: 'Profiles with at least one AI-service grant row.',
        joins: [J.grantToUser()],
        caveats: [C.changeLog + ' So this counts identities with grant *events*, not current token holders.'],
      },
      {
        key: 'kpi-violations-naming-users', name: 'Violations naming users',
        reads: [{ feed: 'dlp-violations', fields: ['(whole row)'] }, { feed: 'security-violations', fields: ['(whole row)'] }, { feed: 'responsible-ai-violations', fields: ['(whole row)'] }],
        derivation: 'Sum of per-profile findings.',
        joins: [J.violationToUser('all three violation feeds')],
        caveats: [C.violationTriple, 'Rows where no email-shaped string is found are dropped silently.'],
      },
      {
        key: 'panel-former-employees', name: 'Former employees still active',
        what: 'Deactivated accounts that are still generating AI traffic.',
        reads: [
          { feed: 'users', fields: ['isActive', 'firstName', 'lastName', 'email'] },
          { feed: 'browser-events', fields: ['userEmail', 'sourceApplication', 'timestamp'] },
        ],
        derivation: 'Every identity whose directory record is inactive and which still has events, listing the apps touched and the last sighting.',
        joins: [J.userToDirectory()],
        caveats: [
          'The sub-line says traffic came “after deactivation”, but nothing compares a timestamp against a deactivation date — no feed carries one. It means “inactive in the directory AND has events”.',
          C.page() + ' A deactivated user outside the loaded directory page is invisible here.',
        ],
      },
      {
        key: 'panel-breadth-vs-depth', name: 'Breadth vs depth',
        reads: [{ feed: 'browser-events', fields: ['userEmail', 'sourceApplication'] }],
        derivation: 'Apps touched against event volume, split at the medians. Dot colour is the risk tier; a deactivated account draws larger.',
        joins: [],
        caveats: [C.page() + ' Per-user event counts are therefore small and the medians unstable.', 'Quadrant corner labels are fixed text, not derived from the data.'],
      },
      {
        key: 'panel-app-user-intensity', name: 'App × user intensity',
        reads: [{ feed: 'browser-events', fields: ['sourceApplication', 'userEmail', 'domain', 'timestamp'] }],
        derivation: 'Top 8 apps by events against the top 10 identities by events; each cell is that pair’s event count.',
        joins: [J.appToIcon()],
        caveats: ['Two hardcoded caps (8 apps × 10 users).', C.page()],
      },
      {
        key: 'panel-risk-register', name: 'Risk register',
        reads: [{ feed: 'users', fields: ['email', 'firstName', 'lastName', 'isActive', 'roles', 'lastLogin'] }, { feed: 'browser-events', fields: ['userEmail', 'actionTaken', 'timestamp'] }],
        derivation: 'The 25 highest-scoring identities, each row printing its own contributing factors.',
        joins: [J.userToDirectory()],
        caveats: ['Capped at 25; the remainder is reported as a count beneath the table, and the quadrant and heatmap above plot the full set.', 'The score is a Discovery heuristic over one page per feed — a ranking aid, not a measurement.'],
      },
    ],
  },

  /* ===================== Security · Shadow vs Governed ===================== */
  'shadow-governed': {
    note: 'The governed share mixes two time bases on purpose and says so: weights are all-time server aggregates while enforcement shares come from one page of events. `users` is loaded by this page but never read.',
    components: [
      {
        key: 'estate', name: 'The observed estate (shared by every panel)',
        what: 'Every observed app with exactly one governance tier.',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'eventCount', 'uniqueUserCount'] },
          { feed: 'browser-events', fields: ['sourceApplication', 'actionTaken', 'timestamp', 'domain'] },
          { feed: 'endpoint-apps', fields: ['name', 'type'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService'] },
        ],
        derivation: 'Tier is decided in strict precedence: locally sanctioned → locally diverted → locally blocked → policy acted on ≥50% of observed traffic → seen on an endpoint or holding a grant (“visible, unmanaged”) → otherwise shadow. The first four count as governed.',
        joins: [J.appToEvents(), J.appToEndpoint(), J.appToGrant(), J.appToIcon()],
        local: ['The first three tiers exist only in this browser’s sanction register. No Airia feed carries a sanction state.'],
        caveats: [C.topApps, 'Weight is an all-time server aggregate while enforced share is from one 50-row page — two time bases in one ratio.'],
      },
      {
        key: 'kpi-governed-share', name: 'Governed share',
        reads: [{ feed: 'shadow-ai-top-apps', fields: ['eventCount'] }, { feed: 'browser-events', fields: ['actionTaken'] }],
        derivation: 'Traffic-weighted: events to governed-tier apps over all observed events.',
        joins: [],
        local: ['Sanctioning an app in this browser moves its whole traffic share into the governed band.'],
        caveats: ['A snapshot, not a trend — no sanction history exists anywhere.'],
      },
      {
        key: 'kpi-unmanaged-apps', name: 'Unmanaged apps',
        reads: [{ feed: 'shadow-ai-top-apps', fields: ['sourceApplication'] }],
        derivation: 'Apps in the visible-unmanaged or shadow tiers.',
        joins: [],
        caveats: [C.topApps],
      },
      {
        key: 'kpi-users-unmanaged', name: 'Users on unmanaged AI',
        reads: [{ feed: 'shadow-ai-top-apps', fields: ['uniqueUserCount'] }],
        derivation: 'Sum of unique users across unmanaged apps — app-user pairs, so one person can count more than once.',
        joins: [],
        caveats: ['An app seen only in browser-events contributes 0, because unique-user counts exist only on the top-apps aggregate. An undercount, and not flagged on screen.'],
      },
      {
        key: 'kpi-policy-actions', name: 'Policy actions in window',
        reads: [{ feed: 'browser-events', fields: ['actionTaken'] }],
        derivation: 'Events matching block, warn, deny or redirect.',
        joins: [],
        caveats: ['“Window” means the loaded page, not a time range.'],
      },
      {
        key: 'kpi-governed-backbone', name: 'Governed backbone',
        reads: [{ feed: 'gateway-monitoring', fields: ['(server total)', 'requestModel'] }],
        derivation: 'Server-reported gateway request total, with distinct models from the loaded rows.',
        joins: [],
        caveats: [C.mixedScope + ' The real distinct-model list is a separate endpoint that Discovery does not call.'],
      },
      {
        key: 'panel-the-split', name: 'The split',
        reads: [{ feed: 'shadow-ai-top-apps', fields: ['eventCount'] }, { feed: 'browser-events', fields: ['actionTaken'] }],
        derivation: 'Traffic weight per tier as a 100% stacked bar, with the tier rule printed beneath it.',
        joins: [],
        local: ['Tier assignment can be changed by the local register.'],
        caveats: ['Percentages are of loaded/aggregated weight, not tenant traffic.'],
      },
      {
        key: 'panel-governance-ladder', name: 'Governance ladder',
        reads: [
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'eventCount', 'uniqueUserCount'] },
          { feed: 'browser-events', fields: ['actionTaken', 'timestamp'] },
          { feed: 'endpoint-apps', fields: ['name', 'type'] },
          { feed: 'cloud-ai-platform', fields: ['isAIService'] },
        ],
        derivation: 'Every observed app with its tier, weight, users and signals. Sanction / Block / Divert write to the local register.',
        joins: [J.appToEndpoint(), J.appToGrant()],
        local: ['All three action buttons write to browser storage only. They mirror the browser policy’s block list and redirect mappings, which have no captured endpoint — the browser-policy feed has no endpoint at all.'],
        caveats: ['Category is the endpoint app type and is blank for any app the fuzzy endpoint match missed.'],
      },
      {
        key: 'panel-why-number-moves', name: 'Why the number can move',
        what: 'What would actually shift the governed share, and what would not.',
        reads: [
          { feed: 'gateway-monitoring', fields: ['(server total)', 'requestModel'] },
          { feed: 'shadow-ai-top-apps', fields: ['eventCount'] },
        ],
        derivation: 'Two live figures inside otherwise static copy: the gateway request total with its distinct model count, and the share of observed traffic belonging to unmanaged apps.',
        joins: [],
        caveats: ['States plainly that this is a snapshot, not a trend — no sanction history exists anywhere in the catalog.'],
      },
      {
        key: 'panel-register', name: 'Register',
        reads: [],
        derivation: 'What has been sanctioned, blocked or diverted in this browser, with a locally-stamped time.',
        joins: [],
        local: [C.local + ' Nothing here has been sent to the tenant.'],
        caveats: ['Entirely non-feed. Clearing the register removes it with no server-side trace, because there never was one.'],
      },
    ],
  },

  /* ===================== Privacy · Data Exposure ===================== */
  'privacy-exposure': {
    note: 'Every field on this page is read defensively, because the violation feeds declare no columns. Each reader tries a list of candidate keys in order and reports absence rather than guessing a zero.',
    components: [
      {
        key: 'normalisation', name: 'Violation normalisation (shared)',
        what: 'How an unconfirmed violation row is turned into a usable record.',
        reads: [
          { feed: 'dlp-violations', fields: ['severity|severityLevel|riskLevel|risk', 'policyName|ruleName|violationType|title|name|reason|description', 'timestamp|createdAt|occurredAt|detectedAt|startTime', 'userEmail|userIdentifier|userName|email|user', 'dataTypes|dataType|detectedEntities|entities|infoTypes|classifications', 'action|actionTaken|outcome|disposition|enforcementAction'] },
          { feed: 'security-violations', fields: ['severity|severityLevel|riskLevel|risk', 'timestamp|createdAt|occurredAt|detectedAt|startTime', 'userEmail|userIdentifier|userName|email|user'] },
          { feed: 'responsible-ai-violations', fields: ['severity|severityLevel|riskLevel|risk', 'timestamp|createdAt|occurredAt|detectedAt|startTime', 'userEmail|userIdentifier|userName|email|user'] },
        ],
        derivation: 'For each aspect the first non-empty candidate key wins. A missing severity defaults to High for DLP and security rows, Medium for responsible-AI. A missing user falls back to any email-shaped string on the row.',
        joins: [J.violationToUser('all three violation feeds')],
        caveats: [C.documented, C.violationTriple, 'A severity default of High means rows with no severity field land in the Critical/High KPI.'],
      },
      {
        key: 'kpi-dlp-violations', name: 'DLP violations',
        reads: [{ feed: 'dlp-violations', fields: ['(row count)', '(server total)'] }],
        derivation: 'Loaded row count, with the server total shown beside it when larger.',
        joins: [],
        caveats: ['Because the bitmask requests all types, this is every violation type, not DLP alone.', C.page()],
      },
      {
        key: 'kpi-critical-high', name: 'Critical / High',
        reads: [{ feed: 'dlp-violations', fields: ['severity|severityLevel|riskLevel|risk'] }],
        derivation: 'Violations ranking Critical or High.',
        joins: [],
        caveats: [C.violationTriple, 'Rows with no severity field default to High and are counted here.'],
      },
      {
        key: 'kpi-stopped-at-source', name: 'Stopped at source',
        reads: [{ feed: 'dlp-violations', fields: ['action|actionTaken|outcome|disposition|enforcementAction'] }],
        derivation: 'Share of rows carrying an outcome whose outcome reads blocked or redacted.',
        joins: [],
        caveats: ['The denominator is only rows that carry any outcome field; with none, the tile reads an em-dash rather than 0%.'],
      },
      {
        key: 'kpi-identities-implicated', name: 'Identities implicated',
        reads: [{ feed: 'dlp-violations', fields: ['userEmail|userIdentifier|userName|email|user'] }],
        derivation: 'Distinct identities named on a violation.',
        joins: [J.violationToUser('all three violation feeds')],
        caveats: ['Any email-shaped string anywhere on the row counts as an identity, including one in free text.'],
      },
      {
        key: 'kpi-apps-implicated', name: 'Apps implicated',
        reads: [{ feed: 'dlp-violations', fields: ['(whole row)'] }, { feed: 'shadow-ai-top-apps', fields: ['sourceApplication'] }, { feed: 'browser-events', fields: ['sourceApplication', 'domain'] }],
        derivation: 'Distinct observed apps mentioned anywhere on a violation row.',
        joins: [J.appToViolation('the violation feeds'), J.appToIcon()],
        caveats: ['First match wins, so a row mentioning two apps is attributed to one, and the order of the app list decides which.'],
      },
      {
        key: 'panel-violations-14d', name: 'Violations, last 14 days',
        reads: [{ feed: 'dlp-violations', fields: ['timestamp|createdAt|occurredAt|detectedAt|startTime'] }],
        derivation: 'Fourteen day buckets stacked by violation kind.',
        joins: [],
        caveats: ['One page per feed, so days before the window edge read as zero here — not as calm.', 'Bucket keys are UTC dates while labels are local, so a row near midnight can land in the neighbouring bar.'],
      },
      {
        key: 'panel-severity-outcome', name: 'Severity & outcome',
        reads: [{ feed: 'dlp-violations', fields: ['severity|severityLevel|riskLevel|risk', 'action|actionTaken|outcome|disposition|enforcementAction'] }],
        derivation: 'Donut over the fixed set Critical / High / Medium / Low; three outcome bars for Blocked / Redacted / Alerted.',
        joins: [],
        caveats: ['A severity outside those four is absent from the ring but still inside the centre total, so the ring will not sum to the number in the middle.', 'An outcome outside those three regexes is counted in the denominator but shown in no bar.'],
      },
      {
        key: 'panel-data-types', name: 'Data types detected',
        reads: [{ feed: 'dlp-violations', fields: ['dataTypes|dataType|detectedEntities|entities|infoTypes|classifications'] }],
        derivation: 'Frequency of each detected data type across all violations, top 8.',
        joins: [],
        caveats: ['The sub-line says “what the DLP engine saw”, but the map is built from all three kinds.', 'Rows naming no recognisable type are reported as unclassified rather than zero.'],
      },
      {
        key: 'panel-exposure-by-app', name: 'Exposure by application',
        reads: [{ feed: 'dlp-violations', fields: ['(whole row)'] }, { feed: 'shadow-ai-top-apps', fields: ['sourceApplication'] }],
        derivation: 'Per matched app, counts by kind, top 8 by total.',
        joins: [J.appToViolation('the violation feeds')],
        caveats: ['Violations matching no observed app are simply absent from the panel.'],
      },
      {
        key: 'panel-recent-violations', name: 'Recent violations',
        what: 'The newest violations, in order, each opening its full record.',
        reads: [
          { feed: 'dlp-violations', fields: ['severity|severityLevel|riskLevel|risk', 'policyName|ruleName|violationType|title|name|reason|description', 'timestamp|createdAt|occurredAt|detectedAt|startTime', 'userEmail|userIdentifier|userName|email|user', 'dataTypes|dataType|detectedEntities|entities|infoTypes|classifications', 'action|actionTaken|outcome|disposition|enforcementAction'] },
          { feed: 'security-violations', fields: ['severity|severityLevel|riskLevel|risk', 'timestamp|createdAt|occurredAt|detectedAt|startTime', 'userEmail|userIdentifier|userName|email|user'] },
          { feed: 'responsible-ai-violations', fields: ['severity|severityLevel|riskLevel|risk', 'timestamp|createdAt|occurredAt|detectedAt|startTime', 'userEmail|userIdentifier|userName|email|user'] },
        ],
        derivation: 'All normalised violations sorted newest first, capped at 12 with the remainder counted.',
        joins: [J.appToViolation('the violation feeds'), J.violationToUser('the violation feeds')],
        caveats: [C.violationTriple, C.documented, 'The drill-in renders only the fields actually present, so an absent field shows as absent rather than as a guessed value.'],
      },
      {
        key: 'panel-top-identities', name: 'Top implicated identities',
        reads: [{ feed: 'dlp-violations', fields: ['userEmail|userIdentifier|userName|email|user', 'severity|severityLevel|riskLevel|risk', 'dataTypes|dataType|detectedEntities|entities|infoTypes|classifications'] }, { feed: 'users', fields: ['email', 'firstName', 'lastName'] }],
        derivation: 'Per identity, total violations, worst severity and deduplicated data types; top 8.',
        joins: [J.violationToUser('the violation feeds'), J.userToDirectory('violation user')],
        caveats: [C.page() + ' So most identities will not resolve to a name.', 'Worst severity floors at Low even for rows with no severity field.'],
      },
    ],
  },

  /* ===================== Platform · MCP & Gateway ===================== */
  'platform-mcp': {
    note: 'Two hosts and two windows. The tool registry is all-time on the API host; the request log is a fixed 7-day window on the MCP-gateway host, and nothing keys one to the other.',
    components: [
      {
        key: 'kpi-tools-registered', name: 'MCP tools registered',
        reads: [{ feed: 'mcp-tools', fields: ['(row count)'] }],
        derivation: 'Row count of the tools page.',
        joins: [],
        caveats: [C.page() + ' The endpoint’s own total is not read, so a larger registry reads short with no indication.'],
      },
      {
        key: 'kpi-gateway-routed', name: 'Gateway-routed',
        reads: [{ feed: 'mcp-tools', fields: ['routeThroughACC'] }],
        derivation: 'Share of tools whose routeThroughACC is not strictly false.',
        joins: [],
        caveats: ['A null or absent routeThroughACC counts as routed here, but renders as “Direct” in the inventory table below — the two disagree.'],
      },
      {
        key: 'kpi-mcp-calls', name: 'MCP calls',
        reads: [{ feed: 'mcp-request-log', fields: ['(row count)', '(server total)'] }],
        derivation: 'Loaded call count, with the 7-day server total beside it.',
        joins: [],
        caveats: [C.window7],
      },
      {
        key: 'kpi-failed-calls', name: 'Failed calls',
        reads: [{ feed: 'mcp-request-log', fields: ['status'] }],
        derivation: 'Calls whose status does not read as success, ok or a 2xx code.',
        joins: [],
        caveats: ['A missing or empty status reads as failed.', C.window7],
      },
      {
        key: 'kpi-constraint-rules', name: 'Constraint rules',
        reads: [{ feed: 'constraint-rules', fields: ['(row count)'] }, { feed: 'agent-constraint-enforcement', fields: ['action'] }],
        derivation: 'Rule count, with blocked decisions beside it.',
        joins: [{ left: 'constraint-rules row', right: 'agent-constraint-enforcement row', how: 'NO JOIN EXISTS', why: 'Two feeds counted independently in one tile; nothing keys a rule to the decision it produced.' }],
        caveats: [C.documented, 'Only active rules are requested, so inactive ones are excluded from the count.'],
      },
      {
        key: 'panel-mcp-inventory', name: 'MCP service inventory',
        reads: [
          { feed: 'mcp-tools', fields: ['name', 'provider', 'apiEndpoint', 'projectName', 'routeThroughACC', 'useJwtForwarding'] },
          { feed: 'mcp-request-log', fields: ['assetName', 'status', 'startTime'] },
        ],
        derivation: 'Per tool: matched calls, failures and last call time, ranked by calls.',
        joins: [J.callToTool()],
        caveats: [C.window7 + ' So “calls, window” is bounded by 50 calls across ALL tools.', 'Last-call time is compared as a string rather than a date.', 're-routing a tool has no wired endpoint.'],
      },
      {
        key: 'panel-gateway-by-model', name: 'Gateway traffic by model',
        reads: [{ feed: 'gateway-monitoring', fields: ['requestModel', 'providerType', 'totalTokens', 'statusCode'] }],
        derivation: 'Requests, tokens and errors grouped by model, top 8. A non-2xx status counts as an error.',
        joins: [],
        caveats: ['The latest gateway page only — 50 rows out of a very large total, and the panel says so.', 'A missing status code counts as an error.'],
      },
      {
        key: 'panel-tool-executions', name: 'Tool executions, 30d',
        reads: [{ feed: 'cost-tools', fields: ['toolName', 'totalExecutions', 'successRate'] }],
        derivation: 'Top 8 tools by executions in the 30-day rollup.',
        joins: [{ left: 'cost-tools.toolName', right: 'mcp-tools.name', how: 'DELIBERATELY NOT JOINED', why: 'The panel mixes MCP servers and built-ins and says so; cost-tools.mcpServerId is available but not read, so no tool here is tied to a registry row.' }],
        caveats: [C.window30, 'Tool executions carry no token cost, so the cost columns are zero by design.'],
      },
      {
        key: 'panel-guardrails', name: 'Guardrails on tool use',
        reads: [{ feed: 'constraint-rules', fields: ['name'] }, { feed: 'agent-constraint-enforcement', fields: ['action', 'toolName', 'agentName', 'timestamp'] }],
        derivation: 'Rule-name chips beside the most recent enforcement decisions.',
        joins: [{ left: 'constraint-rules row', right: 'agent-constraint-enforcement row', how: 'NO JOIN EXISTS', why: 'Rules and decisions are rendered side by side; no linkage is available.' }],
        caveats: [C.documented + ' The field names action, toolName and agentName are all guesses.', 'The `details` field arrives as a JSON string and is never parsed.'],
      },
    ],
  },

  /* ===================== FinOps · Spend by Identity ===================== */
  'finops-spend': {
    note: 'Every figure is a 30-day rollup capped at 50 rows and sorted server-side by cost, so every total on this page is a floor. All dollar values are rounded to whole dollars.',
    components: [
      {
        key: 'kpi-model-spend', name: 'Model spend, 30d',
        reads: [{ feed: 'cost-models', fields: ['totalCost'] }],
        derivation: 'Sum of totalCost over the loaded models.',
        joins: [],
        caveats: ['A floor, stated in the tile hint: the /totals sibling endpoint reports the tenant-wide figure and is not called.', C.window30],
      },
      {
        key: 'kpi-tokens', name: 'Tokens, 30d',
        reads: [{ feed: 'cost-models', fields: ['totalInputTokens', 'totalOutputTokens'] }],
        derivation: 'Input plus output tokens summed over loaded models.',
        joins: [],
        caveats: [C.window30, 'The input/output split is computed and then discarded.'],
      },
      {
        key: 'kpi-spend-zero-outcomes', name: 'Spend with zero outcomes',
        reads: [{ feed: 'cost-agents', fields: ['successRate', 'totalExecutions', 'totalCost'] }],
        derivation: 'Cost of agents with executions and a success rate of exactly 0.',
        joins: [],
        caveats: [C.documented + ' Discovery omits the ProjectId filter Airia’s own UI sends.', 'Strict zero here, but the remediation queue also accepts the string "0" — the two can disagree by one agent.'],
      },
      {
        key: 'kpi-budgets-blocking', name: 'Budgets blocking',
        reads: [{ feed: 'budget-evaluations', fields: ['result'] }],
        derivation: 'Budgets whose result reads as blocking, with warnings beside them.',
        joins: [],
        caveats: [C.documented + ' The path was confirmed only by a probe, not a captured session.', 'The sub-label prints “requests being refused” even when nothing is blocking, whenever there are no warnings.'],
      },
      {
        key: 'kpi-identities-with-spend', name: 'Identities with spend',
        reads: [{ feed: 'cost-users', fields: ['(row count)'] }],
        derivation: 'Row count of the per-user rollup page.',
        joins: [],
        caveats: ['Capped at 50 by construction — this number cannot exceed the page size. The /users/totals sibling is not called.'],
      },
      {
        key: 'panel-spend-by-identity', name: 'Spend by identity',
        reads: [{ feed: 'cost-users', fields: ['userId', 'totalCost', 'totalExecutions'] }, { feed: 'users', fields: ['id', 'firstName', 'lastName', 'email'] }],
        derivation: 'Top 8 identities by cost.',
        joins: [J.costUserToDirectory()],
        caveats: [C.page() + ' The join fails for most tenants, and unresolved rows render a raw GUID that is not clickable.', 'No feed carries a department, so identity is the finest available cut.'],
      },
      {
        key: 'panel-spend-by-agent', name: 'Spend by agent',
        reads: [{ feed: 'cost-agents', fields: ['agentName', 'totalCost', 'totalExecutions', 'successRate'] }],
        derivation: 'Top 8 agents by cost; a zero-success agent with executions is flagged as paying for failure.',
        joins: [],
        caveats: [C.documented, C.window30],
      },
      {
        key: 'panel-spend-by-model', name: 'Spend by model',
        reads: [{ feed: 'cost-models', fields: ['modelName', 'totalCost'] }],
        derivation: 'Top 6 models as donut slices, the remainder summed into one “N more” slice.',
        joins: [],
        caveats: ['The centre label admits the page-sample scope.', 'A non-numeric cost contributes zero.'],
      },
      {
        key: 'panel-budgets-vs-limits', name: 'Budgets against limits',
        reads: [{ feed: 'budget-evaluations', fields: ['budgetName', 'level', 'period', 'spent', 'limit', 'percentUsed', 'thresholdPercent', 'result'] }],
        derivation: 'Every loaded budget ranked by percent used, with a tick at its threshold.',
        joins: [{ left: 'budget-evaluations.level', right: 'cost-users / cost-agents', how: 'NOT JOINED', why: 'level is the axis the API implies for attributing spend to a budget, but nothing on this page uses it.' }],
        caveats: [C.documented, 'Bars clamp at 100%, so a budget at 300% used looks identical to one exactly at its limit.', 'The sub-title says breaches are auto-queued in Remediation — true, but that page applies a DIFFERENT breach rule, firing on percent-used against threshold regardless of result.'],
      },
      {
        key: 'panel-daily-spend', name: 'Daily charged spend',
        reads: [{ feed: 'budget-spend-chart', fields: ['date', 'counted', 'warning', 'blocked'] }],
        derivation: 'Stacked bars per day bucket.',
        joins: [],
        caveats: [C.documented, 'Only a day granularity is sent — no start or end date — so the window is whatever the server defaults to.', 'The x label is a character slice of the date string rather than a parsed date.', 'The response carries a summary object that is not read.'],
      },
    ],
  },

  /* ===================== Remediation Center ===================== */
  remediation: {
    note: 'The queue is derived on every load from eleven feeds and then overlaid with three separate browser-local stores. Nothing here is case state in Airia: closing an item never hides the underlying record.',
    components: [
      {
        key: 'derivation', name: 'The derived queue (shared by every panel)',
        what: 'Ten kinds of actionable finding, each from a named feed.',
        reads: [
          { feed: 'dlp-violations', fields: ['(whole row)'], note: 'Every row becomes an item; severity from the row, defaulting to High.' },
          { feed: 'security-violations', fields: ['(whole row)'], note: 'As above.' },
          { feed: 'responsible-ai-violations', fields: ['(whole row)'], note: 'As above.' },
          { feed: 'users', fields: ['isActive', 'roles', 'lastLogin', 'email'], note: 'Former-employee activity (Critical) and inactive admin (Medium).' },
          { feed: 'browser-events', fields: ['userEmail', 'sourceApplication', 'timestamp'], note: 'Proves a deactivated account is still generating traffic.' },
          { feed: 'cloud-ai-platform', fields: ['isAIService', 'userIdentifier', 'appName'], note: 'OAuth grant (Medium) — the one item type with a documented close route.' },
          { feed: 'cost-agents', fields: ['agentName', 'successRate', 'totalExecutions'], note: 'Failing agent (High).' },
          { feed: 'mcp-tools', fields: ['name', 'routeThroughACC'], note: 'Unrouted MCP tool (Medium).' },
          { feed: 'shadow-ai-top-apps', fields: ['sourceApplication', 'uniqueUserCount'], note: 'Ungoverned AI app — High at 20+ users, else Medium.' },
          { feed: 'endpoint-apps', fields: ['name'], note: 'Feeds the governance tier that decides whether a shadow item is raised.' },
          { feed: 'budget-evaluations', fields: ['budgetName', 'result', 'percentUsed', 'thresholdPercent'], note: 'Budget breach — High when blocking, else Medium.' },
        ],
        derivation: 'Each rule above emits items with a stable key, sorted by severity then recency.',
        joins: [J.userToDirectory(), J.appToViolation('the violation feeds'), J.appToGrant('cloud-ai-platform.appName'), J.appToEndpoint('shadow-ai-top-apps.sourceApplication'), J.appToEvents()],
        local: ['The sanction register SUPPRESSES shadow items: registering an app locally removes its finding from the queue.'],
        caveats: [C.violationTriple + ' Here that means one real violation can produce three separate queue items, since the item key includes the feed id.', C.documented, C.page()],
      },
      {
        key: 'kpi-queue', name: 'Queue',
        reads: [{ feed: 'dlp-violations', fields: ['(via derivation)'] }],
        derivation: 'Total derived items across all eleven feeds.',
        joins: [],
        caveats: ['Every constituent is one page, so the queue is a floor.'],
      },
      {
        key: 'kpi-open', name: 'Open',
        reads: [],
        derivation: 'Items with no locally recorded status, which is the default.',
        joins: [],
        local: ['Status comes from browser storage, joined to derived items by the item key.'],
        caveats: ['On a fresh browser every item is Open, because there is no server-side case state.'],
      },
      {
        key: 'kpi-being-worked', name: 'Being worked',
        reads: [],
        derivation: 'Items marked acknowledged or in progress.',
        joins: [],
        local: [C.local],
        caveats: [],
      },
      {
        key: 'kpi-resolved', name: 'Resolved',
        reads: [],
        derivation: 'Items marked resolved in this browser.',
        joins: [],
        local: [C.local + ' Resolving an item changes nothing in Airia.'],
        caveats: [],
      },
      {
        key: 'kpi-dismissed', name: 'Dismissed',
        reads: [],
        derivation: 'Items accepted as-is in this browser.',
        joins: [],
        local: [C.local],
        caveats: [],
      },
      {
        key: 'panel-open-by-severity', name: 'Open by severity',
        reads: [{ feed: 'dlp-violations', fields: ['severity|severityLevel|riskLevel|risk'] }],
        derivation: 'Open items bucketed Critical / High / Medium / Low.',
        joins: [],
        caveats: ['An item whose severity string is unrecognised lands in no bucket, so the segments can sum to less than the open count in the sub-title.'],
      },
      {
        key: 'panel-age-of-open', name: 'Age of open items',
        reads: [
          { feed: 'dlp-violations', fields: ['timestamp|createdAt|occurredAt|detectedAt|startTime'] },
          { feed: 'browser-events', fields: ['timestamp'] },
          { feed: 'users', fields: ['lastLogin'] },
          { feed: 'cloud-ai-platform', fields: ['occurredAt'] },
          { feed: 'mcp-tools', fields: ['createdAt'] },
        ],
        derivation: 'Days since each item’s own timestamp, bucketed 0–2d / 3–7d / 1–2w / 2–4w / >30d.',
        joins: [],
        caveats: ['Failing-agent and budget items carry NO timestamp by construction, so they are counted as undated and never plotted — the panel states how many.'],
      },
      {
        key: 'panel-queue-table', name: 'Queue',
        reads: [{ feed: 'dlp-violations', fields: ['(via derivation)'] }],
        derivation: 'Filterable by status, type and free text; sorted by status then severity. Capped at 30 rows with the remainder counted.',
        joins: [],
        local: ['The free-text search matches the derived record INCLUDING the locally stored note and status, not the raw feed row.'],
        caveats: ['Type counts in the filter chips are over all statuses, while the severity and age panels above are over open items only.'],
      },
      {
        key: 'panel-item-sheet', name: 'Item drill-in',
        reads: [{ feed: 'cloud-ai-platform', fields: ['appName', 'userIdentifier'] }],
        derivation: 'The full record, status controls, a local note, and the revoke action where it applies.',
        joins: [{ left: 'item.app (matched estate name) or the raw grant appName', right: 'item.user', how: 'concatenated into one local storage key', why: 'Two different app-name spaces can therefore share one key slot.' }],
        local: ['Statuses, notes and the revoke flag live in this browser only.'],
        caveats: ['The revoke route POST /v1/spm/integrations/records/{id}/revoke is documented but NOT WIRED — the button records intent locally.'],
      },
    ],
  },
}

export const provenanceFor = (dashboardId) => PROVENANCE[dashboardId] || null

export const componentProv = (dashboardId, componentKey) => {
  const doc = PROVENANCE[dashboardId]
  if (!doc) return null
  return doc.components.find((c) => c.key === componentKey) || null
}
