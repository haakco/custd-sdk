# custd SDK (TypeScript)

Ingestion client with retry, batching, and optional offline queueing.

## Compatibility

The supported 3.x SDK sends events to `POST /api/v1/events` and batches to
`POST /api/v1/events/batch`. Installation examples below were verified against
release **3.52.0** on 2026-11-17, including Node 26, pnpm 12 and Expo 58 consumers.

## Install

Both packages are public on npmjs and released at every SDK tag:

```bash
pnpm add @haakco/custd-sdk@^3.72.0
```

A pnpm project with `minimumReleaseAge` set should list `@haakco/*` in
`minimumReleaseAgeExclude`, so a new SDK release installs on the day it ships.

## Server-side producer usage

Producer OAuth credentials belong only in trusted backend processes. Browser
applications use the [Browser Tracker](#browser-tracker) or native error client;
Expo/React Native applications use their own authenticated application relay.
Keep the existing company and provision project-owned resources; an application
is not a new tenant. See the root [onboarding/setup guidance](../README.md#producer-setup-helper).

```ts
import { createDogfoodEvent, CustdClient, LocalStorageQueueStorage } from "@haakco/custd-sdk";

const client = new CustdClient({
  baseUrl: "http://localhost:8087",
  oauth: {
    clientId: "producer-client",
    clientSecret: process.env.CUSTD_CLIENT_SECRET ?? "",
    tokenUrl: "http://localhost:4444/oauth2/token",
    audience: "custd",
    scopes: ["events.write"],
  },
  retry: { maxAttempts: 3 },
  batch: { maxBatchSize: 25, flushIntervalMs: 5000 },
  queue: {
    enabled: true,
    storage: new LocalStorageQueueStorage("custd_queue"),
    maxQueueSize: 1000,
  },
  // Batch request bodies are gzip-compressed by default once they reach
  // `thresholdBytes`. Disable with `{ enabled: false }`. Compression is skipped
  // automatically in runtimes without `CompressionStream`. (zstd is a planned
  // follow-up.)
  compression: { enabled: true, thresholdBytes: 1024 },
});

await client.track({
  eventUuid: "...",
  eventTypeSlug: "page-view",
  schemaVersion: "1.0.0",
  timestamp: new Date().toISOString(),
  sessionId: "...",
  anonymousId: "...",
  companySlug: "acme",
  context: {
    page: { path: "/start" },
    device: { type: "desktop" },
    locale: "en-US",
    timezone: "UTC",
    ip: "127.0.0.1",
  },
  payload: { example: true },
});
```

When Custd provisions a producer it returns a flat credential bundle. Pass it
straight to `fromProvisionedProducer` — no OAuth wiring required:

```ts
const client = CustdClient.fromProvisionedProducer(credentials);
await client.track({
  eventTypeSlug: "order.completed",
  schemaVersion: "1.0.0",
  companySlug: credentials.companySlug,
  context: { device: { type: "server" } },
  payload: { orderTotal: 42 }
});
```

Use `redactedProvisionedProducer(credentials)` to show the bundle on a dashboard
without exposing the client secret.

The client also accepts `getToken: () => "<token>"` for existing static-token
or callback integrations. Producer clients should prefer the OAuth2
`client_credentials` config above so token refresh stays inside the SDK.

Trusted broker services can build an admin/provisioning client directly from
Custd provisioning environment variables:

```ts
const broker = CustdClient.fromBrokerEnv(env);

await broker.admin.tenants.create({
  slug: "agency-store-001",
  companyName: "Agency Store 001",
});

const credentials = await broker.provisioning.producers.provision({
  companySlug: "agency-store-001",
  producerSlug: "woocommerce",
  scopeTemplate: "managed-audit-reporting-read",
});
```

`fromBrokerEnv` reads `CUSTD_PROVISIONING_CLIENT_ID`,
`CUSTD_PROVISIONING_CLIENT_SECRET`, `CUSTD_PROVISIONING_TOKEN_URL`,
`CUSTD_PROVISIONING_AUDIENCE`, and either `CUSTD_BASE_URL` or an existing
Custd endpoint such as `CUSTD_PROVISIONING_ENDPOINT`. It defaults the OAuth
request scopes to `admin producers.provision`; pass `{ scopes: [...] }` when a
broker should request a narrower token.

Dogfood producers can use `createDogfoodEvent`:

```ts
const event = createDogfoodEvent({
  eventTypeSlug: "dogfood.producer.metric",
  schemaVersion: "1.0.0",
  companySlug: "haakco",
  sourceSystem: "vorrent",
  sourceCompany: "haakco",
  environment: "production",
  correlationId: "run-123",
  payload: { metric: "media_cache.queue_depth", value: 7 },
  strictPayloadKeys: true,
});
```

`strictPayloadKeys: true` throws if the dogfood sanitizer would drop payload
keys such as `token`, `password`, `signedUrl`, `environment`, or
`sourceSystem`. Leave it off only when backward compatibility with existing
payloads is more important than surfacing dropped data.

`companySlug` is optional on an event: Custd uses the credential's own company, and refuses a different
one. `actingCompanySlug` does not apply to events. `context.device.type` is required.

The SDK rejects plaintext non-local Custd/token URLs. Localhost HTTP is allowed for development.

## Browser Tracker

Use the browser entrypoint for public website analytics. It sends to the
collector endpoints, not the producer OAuth endpoint:

```ts
import { createBrowserTracker } from "@haakco/custd-sdk/browser";

const tracker = createBrowserTracker({
  baseUrl: "https://custd.example.com",
  siteUuid: "site-uuid",
  writeKey: "site_pk_public_write_key",
  allowedOrigins: ["https://www.example.com"],
  batchSize: 25,
});

tracker.installSpaTracking();
```

`installSpaTracking()` sends an initial page view by default, tracks
`pushState`, `replaceState`, and `popstate`, and is idempotent. It sends a page
view only when the route path changes, so a history update that rewrites the
query string alone does not count as a new page. Pass
`trackInitialPageView: false` when the application already sends the first page
view during hydration.

By default a page view carries the sanitized `location.pathname` and
`document.title`. Pass `pageContext` to send a route template instead of the
address bar path and to omit the title, for example when a path segment or the
title names a private tenant page:

```ts
const tracker = createBrowserTracker({
  baseUrl: "https://custd.example.com",
  siteUuid: "site-uuid",
  writeKey: "site_pk_public_write_key",
  allowedOrigins: ["https://www.example.com"],
  pageContext: () => ({ path: "/companies/:companySlug/board" }),
});
```

The provider receives the default `{ path, title }` and a field it leaves out is
not sent. A `path` that is not a safe route path, such as a full URL or one
carrying a query or fragment, is replaced with the default sanitized path, and a
provider that throws sends no page context rather than falling back to page
content.

Every tracked event declares a schema version, `1.0.0` by default. Pass
`schemaVersion` when this Site's collector has a different version enabled: the
collector accepts an event only under a version it has enabled for that event
type, so the configured value and the collector's enabled schema version must
match. A value that is not a dotted numeric version such as `1.0.1` is refused
at construction instead of being sent.

Pass `labels` to stamp every tracked event, including the automatic page views,
with controlled deployment metadata such as the cluster and region this build
runs in:

```ts
const tracker = createBrowserTracker({
  baseUrl: "https://custd.example.com",
  siteUuid: "site-uuid",
  writeKey: "site_pk_public_write_key",
  allowedOrigins: ["https://www.example.com"],
  environment: "production",
  labels: { cluster: "eu-central", region: "eu" },
});
```

These are deployment labels, not visitor data: use build-time configuration
rather than anything derived from the person browsing. Every key and value must
already exist in the tenant's label catalogue, and the reserved `custd.`
namespace stays with the SDK, so `custd.environment` still comes only from
`environment` and a configured label that tries to set it is rejected. The
tracker copies the object at construction, so mutating it afterwards changes
nothing. Without `labels` the envelope carries no labels of its own.

Automatic tracking calls, namely the initial page view, the history hooks,
`popstate`, and background flushes, absorb their own failures so they never
surface as unhandled rejections in the host page. Pass `onFailure` to observe
them as sanitized descriptions:

```ts
onFailure: (failure) => {
  // { source: "page-view" | "flush", status?, rejectedEvents? }
  report(failure);
},
```

The collector answers a batch with one result per event. Events it rejects
permanently are dropped instead of retried and are reported through `onFailure`
as `rejectedEvents`; events that failed with a retryable status stay queued for
the next flush. A batch answer that does not match the collector contract is not
treated as delivered, so the queue keeps its events.

Script-tag installs read `data-site-uuid` and `data-write-key`, then load site
identity/origin config from `/api/v1/sites/{siteUuid}/config`. That platform
endpoint must exist before script-tag installs are usable in production. Until
then, use `createBrowserTracker()` with explicit `allowedOrigins`. When the
endpoint is available, the site config response must include the current origin
in `allowedOrigins`; the browser tracker refuses to run without an
allowed-origin match. Script attributes cannot expand the server-provided origin
list.

```html
<script
  type="module"
  src="https://custd.com/custd-sdk/browser-script.js"
  data-site-uuid="site-uuid"
  data-write-key="site_pk_public_write_key"
></script>
```

Load the stable entry, not a content-hashed artifact name.
`browser-script.js` aliases whatever build the deployed manifest
(`/custd-sdk/browser-manifest.json`) names and is served with a one-hour bounded
cache, so a host picks up new SDK builds without editing its markup, and it can
never be left pointing at a retired artifact. A pinned
`browser-script-<content-hash>.js` URL changes on every release: the markup has
to be edited by hand to upgrade, and the old name stops resolving once the
artifact is gone.

```ts
await window.custd.track("purchase", { amount: 12.99 });
await window.custd.trackPageView();
```

The default mode is cookieless: `anonymousId` and `sessionId` are sent as empty
strings. For consented identity, opt in explicitly:

```ts
const tracker = createBrowserTracker({
  baseUrl: "https://custd.example.com",
  siteUuid: "site-uuid",
  writeKey: "site_pk_public_write_key",
  allowedOrigins: ["https://www.example.com"],
  identityMode: "extended",
  consent: "required",
});

tracker.setConsent("granted");
```

Extended mode starts with consent required for script-tag installs unless
`data-consent="granted"` is present. It stores an anonymous ID in
`localStorage`, a session ID in `sessionStorage`, and all modes honor browser Do
Not Track. Page-exit flushes use `fetch` with `keepalive: true` so the tracker
can keep `credentials: "omit"` on collector requests; normal flushes also use
`fetch` with bearer write-key auth and omitted credentials. Queued events are
kept in memory by default so page URLs and payloads are not persisted; pass
`persistentQueue: true` to opt into `localStorage` queueing, and `maxQueueSize`
to lower the default limit of 1000 queued events. Script-tag installs can opt
into persistent queueing with `data-persistent-queue="true"`. Calling
`setConsent("denied")` clears extended-mode identifiers and queued events.

A page view also carries its sanitized path in the payload, so reporting can
group page views by page. When the first page view of a document arrives from
an AI assistant (the hostnames in `aiAssistantReferrers`, such as `chatgpt.com`,
`perplexity.ai`, `claude.ai`, `gemini.google.com` and `copilot.microsoft.com`),
it carries `referrerClass: "ai-assistant"` and the assistant name as
`aiAssistant`. The referrer URL itself is never sent.

Pass `webVitals: true` (script tag: `data-web-vitals="true"`) to capture
real-user Core Web Vitals with the browser's `PerformanceObserver`. When the page
is first hidden, the tracker sends one `web-vitals` event for the landing path
with `lcp`, `inp`, `fcp` and `ttfb` in milliseconds and `cls` as a score. A
metric the browser does not report, such as INP on a visit with no interaction,
is omitted rather than sent as zero. Single-page route changes do not send
further vitals events, because LCP, FCP and TTFB describe the document load.

The browser-side origin check is a guardrail, not the security boundary.
Collectors must enforce `allowedOrigins`, write-key validity, and rate limits
server-side.

## Hosted apps

An app Custd hosts starts tracking, error capture and sign-in with one call and
no copied configuration. `startHostedApp` reads `/.well-known/custd.json` from
the page's own origin and starts each capability the file enables:

```ts
import { startHostedApp } from "@haakco/custd-sdk/browser";

type AppEvents = {
  "item-created": { kind: string };
  "measurement-added": { value: number };
};

const started = await startHostedApp<AppEvents>({ release: import.meta.env.VITE_COMMIT });
if (started.status === "ready") {
  const { app } = started;
  await app.signIn?.restore(); // only when sign_in is enabled
  await app.trackAppEvent("item-created", { kind: "counter" }); // "tracked" | "tracking_off" | "failed"
  // app.tracker, app.errorCapture, app.problems, app.stop()
} else {
  console.warn(started.error.code); // HOSTED_APP_ERROR_CODES; the app keeps working without Custd
}
```

- `tracking` starts the browser tracker with SPA page views for the app's Site.
  Consent follows the Site's identity mode: a cookieless Site tracks at once, an
  extended Site waits for `app.tracker.setConsent("granted")`. Pass `consent` to
  override that default.
- `error_capture` installs browser error capture with the app's key.
- `sign_in` creates a `BrowserSignIn` for the environment's directory using the
  discovery `redirectUri`.

`startHostedApp` never rejects. A missing or malformed discovery file returns
`{ status: "error", error }`; an enabled capability that cannot start is listed
in `app.problems` while the others keep running. App events must be registered
event types with flat scalar properties; `trackAppEvent` never rejects either.

### App item links

`@haakco/custd-sdk/browser` exports `appItemOwnerUrl`, `appItemShareUrl` and
`parseAppItemLink`, along with the shared DTOs and `AppItemError` error codes.

```ts
import { appItemOwnerUrl, appItemShareUrl, parseAppItemLink } from "@haakco/custd-sdk/browser";

const ownerUrl = appItemOwnerUrl({ host: app.discovery.host, kindPath: "c", token: ownerToken });
const shareUrl = appItemShareUrl({ host: app.discovery.host, kindPath: "c", token: shareToken });
const pasted = parseAppItemLink(input); // owner URL, share URL or bare token; null otherwise
```

### Testing apps without Custd

`@haakco/custd-sdk/testing` is an in-memory Custd for an app's tests. It serves
the discovery file and a PKCE sign-in, records every request in `fake.requests`,
and starts tracking and error capture as recorders that touch no page globals
and send nothing (`fake.trackedEvents`, `fake.capturedErrors`).

```ts
import { startHostedApp } from "@haakco/custd-sdk/browser";
import { FakeCustd, signInWithFake } from "@haakco/custd-sdk/testing";

const fake = new FakeCustd();
const start = await startHostedApp(fake.hostedAppOptions());
if (start.status === "ready" && start.app.signIn) await signInWithFake(fake, start.app.signIn, "alice");
```

In a browser test, route the page's requests to `fake.handle({ method, url,
headers, body })` and serve its `{ status, headers, body }`; sign-in lives under
`/__auth` on the fake's `origin`.

## Browser app user sign-in

`BrowserSignIn` signs a hosted app's users in through the environment's Custd
directory with OAuth 2.0 authorization code and PKCE (S256). The app is a
public client: no client secret is involved. Pending sign-in state and the
token set live in `sessionStorage`; tokens never appear in errors.

```ts
import { BrowserSignIn, signInConfigFromDiscovery } from "@haakco/custd-sdk";

const discovery = await (await fetch("/.well-known/custd.json")).json();
const signIn = new BrowserSignIn(
  signInConfigFromDiscovery(discovery, { redirectUri: `${location.origin}/callback` }),
);

await signIn.restore(); // completes a /callback redirect or refreshes an expired session
await signIn.signIn({ returnTo: "/items" }); // sends the browser to the authorize URL
const session = signIn.currentSession(); // { accessToken, tokenType, expiresAtMs, refreshToken?, idToken?, scopes }
signIn.signOut({ postLogoutRedirectUri: location.origin }); // clears state, then visits end-session
```

The discovery `signIn` block holds `issuer`, `authorizationEndpoint`,
`tokenEndpoint`, `endSessionEndpoint` (optional) and `clientId`. Scopes
default to `openid profile email offline_access`; add `phone` or `address`
only when the app needs them. `email` needs Custd with the OIDC standard claims
and a reconciled application client, which otherwise refuses it as
`invalid_scope`. `readApplicationIdentityClaims(session.idToken)` returns the
typed `ApplicationIdentityClaims` (`name`, `locale`, `zoneinfo`, `email`,
`email_verified`, `phone_number`, `address`, ...) of a token received from the
token endpoint; a server must verify the token before trusting it, and
`parseApplicationIdentityClaims` validates a userinfo body. Key accounts by
`(iss, sub)`, never by `email`. `startSignIn`, `completeSignIn`
and `refreshSession` are the lower-level steps when the app owns navigation.
A redirect whose `state` does not match is refused, and each pending sign-in
is single-use. Failures throw `SignInError` with a `code` from
`SIGN_IN_ERROR_CODES`.

## Browser Site Admin Helpers

Server-side admin code can use `client.admin.sites` to create, list, get,
delete, and rotate browser tracker Sites. `create` returns the public write key
once. `list` and `get` return Site metadata without the write key.
`rotateWriteKey` returns the replacement write key once; update tracker config
and stop using the old key after rotation.

## Site Insights (site domains)

Server-side code can use `client.admin.siteDomains` to claim a host for a Site,
prove control (`verify`, or `attest` from a site-bound broker credential), queue
an audit, read findings and outages, choose the check mode, set the alert
address and connect Google or Bing search numbers. The routes are under
`/api/v1/site-domains`; a system administrator names the tenant with
`{ companySlug }` in the last argument.

```ts
import { SITE_DOMAIN_NOT_VERIFIED_CODE, SiteRule } from "@haakco/custd-sdk";

const domain = await client.admin.siteDomains.create({ siteUuid, host: "example.com" });
// Or omit siteUuid: Custd places the host (SITE_CHOICE_REQUIRED_CODE when it cannot tell).
// Publish domain.ownership.instructions (DNS TXT or well-known file), then:
await client.admin.siteDomains.verify(domain.domainUuid);
await client.admin.siteDomains.requestAudit(domain.domainUuid);

const { findings } = await client.admin.siteDomains.listFindings(domain.domainUuid, "open");
const missingTitles = findings.filter((finding) => finding.rule === SiteRule.TitleMissing);
```

`SiteRule` holds the stable rule IDs a finding carries in `rule`; key any
client-side fix on them. A refused audit of an unverified domain is a
`CustdRequestError` whose `code` is `SITE_DOMAIN_NOT_VERIFIED_CODE`.

Each finding carries a `remedy` (`kind`, `element`, and ready-to-copy
`generated` code for some rules) and `recheckable` when a one-page recheck can
confirm the fix. The page tools are `getPageFacts`,
`requestPageRecheck` / `getPageRecheck` / `listPageRechecks` (up to
`SITE_PAGE_RECHECK_READ_LIMIT` at once; refusals: `SITE_PAGE_NOT_ON_DOMAIN_CODE`,
`SITE_PAGE_RECHECK_LIMIT_CODE`), `checkPage` for draft HTML and `testRobots`.
Search adds `listSearchRows` (its `unavailable` list names providers that cannot
report a dimension) and Search Console URL inspection
(`requestSearchInspection`, `listSearchInspections`). `getProjectContext` /
`setProjectContext` keep a Site's brands, competitors and markets. The client
report reads are `getReport`, `getUptimeHistory`, `getLighthouseHistory` and
`listReportShares` / `createReportShare` / `revokeReportShare`. IndexNow is
`getIndexNow`, `enableIndexNow`, `verifyIndexNowKey`, `submitIndexNow` and
`disableIndexNow`, with `SITE_INDEXNOW_*_CODE` refusals. A measurement
Custd did not take is absent, never `0`.

More reads and controls on the same client:

- Audit pages: `listAuditPages(domainUuid, offset?, limit?)` and `getAuditDelta`
  (new, reopened and fixed findings).
- Lighthouse pages: `getLighthousePages` / `setLighthousePages(domainUuid, urls)`
  (at most five extra pages; `[]` clears them). `getLighthouseHistory(domainUuid, days, { url })`
  reads one extra page.
- Reports: `getReport(domainUuid, { template, days })` (`SiteReportTemplate.Executive`
  or `Full`), and saved reports with `listSavedReports`, `saveReport`, `getSavedReport`,
  `replaceSavedReport`, `deleteSavedReport`. `createReportShare(domainUuid, { reportUuid })`
  shares a saved report.
- Public web data per Site (`siteUuid` optional for a site-bound credential):
  `getWebDomains`, `listWebPages(domain, { after })`, `getTopicTrends`, `getContentGap`,
  and keyword lists with `listKeywordLists`, `saveKeywordList`, `deleteKeywordList`,
  `getKeywordClusters`.
- Referring domains: `getReferringDomains(domain, siteUuid?)` lists the domains linking to one
  of the Site's web domains per source (`SiteLinkSource` bing, commoncrawl, crawl), its Common
  Crawl authority and lost links. A count a source did not report is absent, never `0`.
- Shared search pool (tenant-wide; a site-bound credential is refused with
  `SITE_SEARCH_POOL_SITE_BOUND_CODE`): `getSearchPool`, `setSearchPool(joined, termsVersion?)` and
  `listSearchPoolQueries(search?, limit?)` (refused with `SITE_SEARCH_POOL_NOT_JOINED_CODE`
  before joining). `getRankings` then carries `pool` and each keyword's pooled `pool` band.
  Joining is audited consent: pass the `termsVersion` the caller accepted (the setting's
  `termsVersion`; `SEARCH_POOL_TERMS_VERSION` names the one current at this release). Joining
  without it is refused locally before any request; leaving sends only `{ joined: false }`.
- Page search queries: `getPageSearchQueries(domainUuid, url)` returns one page's queries, title
  options and pages to link from. `checkPage` takes `scope` (`SitePageCheckScope`); a content
  check returns `checkedRules`. `getPageFacts` answers 404 `SITE_PAGE_NOT_READ_CODE` for a page
  nothing has read yet. Keyword clusters carry Bing `demand`, and keyword lists `related` keywords.
- GA4: `getAnalytics`, `connectAnalytics(domainUuid, { propertyId })` and `disconnectAnalytics`.
  `retrySearchImport(domainUuid, provider)` retries a failing search import.
- Export: `getExport(domainUuid)` and `listExportSearchMetrics(domainUuid, { offset, limit })`.
- Operators: `client.admin.siteInsights.listTasks()` reads the Site Insights tasks' state.
- Draft tools: `checkPage` takes optional `previousUrl` and `phrase` and returns `slug`,
  `redirect` (format `redirect`) and `phrase`; page facts carry `shareImage` and `faqSchema`.
  `compareWording(domainUuid, { first, second })` measures shared wording as the
  `content.near-duplicate` rule does; `sharedPercent` is absent when the texts were not compared.
  `comparePageWording(domainUuid, { firstUrl, secondUrl })` compares two stored checks from
  one verified domain and returns each page's evidence state. Neither URL is fetched.
- Campaign links: `listCampaignLinks(domainUuid, includeArchived?)`, `createCampaignLink` and
  `archiveCampaignLink` keep a domain's saved UTM links (409 `SITE_CAMPAIGN_LINK_TAKEN_CODE` or
  `SITE_CAMPAIGN_LINK_LIMIT_CODE`).
- Next actions: `getNextActions(domainUuid)` returns the status, one plain `headline`, what is not
  checked yet and the three most important actions in Custd's fixed order (`SiteNextActionKind`;
  show an unknown kind by its `title` and `why`). `getPortfolioSummary()` gives every domain's
  status, open findings and `firstAction`, worst first; a report's `nextActions` are the same three.
  The `site-insights-read` scope template provisions a credential that reads only these two calls.
- Access logs: `getTraffic(domainUuid, from?, to?)`, `getAIVisibility`, and
  `replayAccessLogHour(hourStart)` for system administrators.
- Rank tracking: `getRankings(domainUuid, days?)`, `trackKeyword`,
  `updateTrackedKeyword` (always sends `paused`; an omitted `notifyPosition` keeps the
  stored one), `untrackKeyword`. A day that did not rank has no `position`.
- Search value: `getFindingSearchImpact(domainUuid, findingUuid, days?)` compares a fixed
  finding's page in search before and after the fix, and `getSearchValue(domainUuid, goals, days?)`
  credits up to five goal event types to search landing pages. Unmeasured numbers are absent.
- Ownership: a host is verified by DNS through a proven company domain that covers it
  (`admin.domains`); `ownership.companyDomainUuid` and `ownership.companyDomain` name it, and
  `ownership.instructions.dnsRecordDomain` is the company domain the TXT record proves. The DNS
  instruction fields are absent when the company has no domain to prove for the host yet. Staff
  approve the company domain, not the Site domain.
- Uptime: `requestUptimeCheck(domainUuid)` queues a public check; `acknowledgeIncident(domainUuid, incidentUuid)`
  marks an open incident as seen (`acknowledgedAt`).
- Finding dismissals: `listFindingDismissals`, `dismissFinding(domainUuid, { findingUuid, scope: "rule" | "url", reason })`,
  `restoreFinding(domainUuid, dismissalUuid)`.
- Heartbeats for scheduled jobs: `listHeartbeats`, `createHeartbeat(domainUuid, { name, schedule: { cron, timezone, graceMinutes } })`,
  `rotateHeartbeat`, `deleteHeartbeat`. Create and rotate return the write token once.
- Maintenance windows: `listMaintenance`, `scheduleMaintenance(domainUuid, { windowUuid, startsAt, endsAt })` (reuse
  `windowUuid` on retry), `cancelMaintenance(domainUuid, windowUuid)`.
- Private uptime: `getPrivateUptime`, `createPrivateUptime(domainUuid, networkLabel)`, `requestPrivateUptime`,
  `rotatePrivateUptime`, `deletePrivateUptime`. Create and rotate return the probe's write token once.
- Browser collector: `setBrowserCollector(domainUuid, { mode: "enabled", environment })` returns the browser key
  (repeating an identical enable returns the same key); `{ mode: "disabled" }` turns it off.
- Empty lists decode as `[]`.
- Older servers (3.46.0) send no report `template` or Lighthouse `url` / `pages`; those fields
  are then absent (no pages).

Each refusal code is a named constant, such as `SAVED_SITE_REPORT_NAME_TAKEN_CODE`,
`SITE_KEYWORD_LIST_LIMIT_CODE`, `ACCESS_LOG_HOUR_INVALID_CODE` or
`SITE_TRACKED_KEYWORD_DUPLICATE_CODE`.

## Schema Admin Helpers

Server-side setup code can use `client.admin.schemas`:

Supported feature parity and intentionally missing helpers are documented in the SDK
root README.

```ts
const schemaJson = JSON.stringify({ type: "object" });
const candidate = { tenantSlug: "acme", eventTypeSlug: "courib.delivery.created", dialect: "jsonschema" as const, schemaJson };

await client.admin.schemas.validate(candidate);
await client.admin.schemas.dryRun("acme", "courib.delivery.created", { ...candidate, samples: [{}] });
await client.admin.schemas.enableVersion("acme", "courib.delivery.created", {
  tenantSlug: "acme",
  eventTypeSlug: "courib.delivery.created",
  version: "1.1.0",
});
```

## React Native

### Expo and React Native entry

Import from `@haakco/custd-sdk/react-native`. It needs no Node module and no browser page. The app passes in the
browser, randomness and storage, so the SDK adds no native module of its own.

```sh
npx expo install expo-web-browser expo-crypto expo-secure-store @react-native-async-storage/async-storage
```

```ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { AppEventTracker, AppSignIn, secureTokenStore } from "@haakco/custd-sdk/react-native";

// Sign in with the app's own redirect address, which the app declaration lists under native sign-in.
const session = await AppSignIn.open("https://my-app.custd.dev", {
  redirectUri: "myapp://callback",
  browser: WebBrowser,
  crypto: Crypto,
  store: secureTokenStore(SecureStore),
});
await session.signIn(); // opens the system browser once, then reuses the stored login
const token = await session.accessToken(); // refreshed when needed, one refresh at a time
await session.signOut();

// Screens and events, with the Site's mobile key (`site_mk_...`).
const events = new AppEventTracker({
  baseUrl: "https://custd.example.com",
  mobileKey: "site_mk_...",
  storage: AsyncStorage,
  platform: "ios",
  appVersion: "1.0.0",
});
await events.screen("items");
await events.flush(); // also call it from createMobileFlushTriggers
```

- **The mobile key is public.** It ships inside the app. It can only write events and error reports for one Site,
  inside that Site's environments and rate limit, and an administrator can rotate or revoke it.
- **Screens are page views** whose path is the screen name. Other events need an event type the Site accepts, such as
  `custom-event`.
- The same entry exports mobile error capture, `watchChannel` for live updates and the app item link helpers.

### Your own relay

Mobile applications must not contain Custd producer credentials, provisioned
producer bundles, or tenant-wide `reporting:read` tokens. Send events to an
application-authenticated relay instead. The relay owns its Custd client and
producer credentials; the app sends only allowlisted, pseudonymous event data.
Likewise, have the relay render or authorize reporting results rather than
shipping a tenant-wide reporting token to the app.

The SDK provides dependency-free async queue and lifecycle primitives for Expo
or React Native. Pass your installed AsyncStorage-, AppState-, and
NetInfo-shaped implementations in; the SDK does not import or require those
packages. The queue keeps event IDs and ordering across storage restarts,
evicts oldest events at its configured bound, and retains unacknowledged events
after a partial batch response.

Use `createMobileEvent()` for app-originated events. It accepts only iOS or
Android platform context, a semantic app version, BCP 47 locale, IANA timezone,
network state, and exactly one explicit anonymous or authenticated subject.
The helper rejects unknown context fields and credential-shaped payload fields
such as producer secrets, client secrets, or reporting tokens. Mobile apps send
these allowlisted event envelopes to an application-authenticated relay; they
must not contain Custd producer credentials or reporting-read credentials.

```ts
import { AppState } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AsyncEventQueue,
  createMobileAsyncQueueStorage,
  createMobileFlushTriggers,
} from "@haakco/custd-sdk";

const queue = new AsyncEventQueue(
  createMobileAsyncQueueStorage(AsyncStorage, "custd.mobile.events"),
  1_000,
);
await queue.load();

const removeLifecycleTriggers = createMobileFlushTriggers({
  appState: AppState,
  network: NetInfo,
})(async () => {
  // Send a bounded `await queue.peek(limit)` batch to the authenticated
  // application relay. Acknowledge only event UUIDs accepted by that relay.
  const events = await queue.peek(50);
  const acceptedIDs = await sendEventsToApplicationRelay(events);
  await queue.acknowledge(acceptedIDs);
});
```

Call `removeLifecycleTriggers()` during application shutdown. A manual flush
uses the same bounded relay path; do not call a Custd producer endpoint from
the app or persist credentials alongside queued events.

```ts
const events = await queue.peek(50);
await queue.acknowledge(await sendEventsToApplicationRelay(events));
```

## Dev smoke test (Hydra)

Requires dev stack running with Hydra using JWT access tokens and ingest-api configured with `AUTH_JWKS_URL`.

```bash
export AUTH_JWKS_URL="http://localhost:4444/.well-known/jwks.json"
cd sdk-js
pnpm run smoke:dev
```

The smoke test uses `scripts/dev-hydra-token.sh` and `scripts/dev-seed-core.sh` to create a dev OAuth client and seed core tables (company, device type, event type, schema).

To run all SDK checks, use `mise exec -- just check` from the repository root.

## Lifecycle administration

The TypeScript SDK exposes typed admin clients for the five lifecycle
namespaces. Forward-only: no deprecated aliases.

```ts
const admin = client.admin();

// Tenant storage: list/get/create/revoke. The server assigns the bucket and root prefix.
const loc = await admin.tenantStorage.create();

// Subject exports: full request lifecycle.
const exp = await admin.subjectExports.create({
  opaqueSubjectId: "subject-01J5...",
  scope: "both",
  idempotencyKey: "acme-2026-07-31",
});
// Each artifact downloads by its own scope: access or portability. download returns the bundle bytes
// after checking their length and SHA-256; downloadStream streams a larger one. An expired export answers 410.
const { bytes } = await admin.subjectExports.download(exp.id, "portability");

// Physical erasures: NO cancel/retry.
const force = await admin.privacyErasures.force("acme", "pe_01J5...");

// Retention policies: list/get/upsert/delete + preview/apply/listRuns (follow nextOffset while hasMore).
const runs = await admin.retention.listRuns("acme", { limit: 25 });

// Offboarding: full request lifecycle + schedules.
const sched = await admin.offboarding.schedule({
  tenantSlug: "acme",
  effectiveAt: "2026-12-31T00:00:00Z",
  gracePeriodDays: 30,
  reason: "contract_end",
  status: "scheduled",
});

const request = await admin.offboarding.requestOffboarding(
  { confirmation: "acme" },
  { idempotencyKey: "acme-offboarding-2026-12-31" },
);

// Large downloads stream: the body arrives as a ReadableStream with the server's request id.
// download() buffers and verifies a bundle up to 64 MiB; downloadStream() leaves the checksum
// (stream.checksumSha256) for the caller to check against what it stored.
const bundle = await admin.offboarding.downloadStream(request.requestUuid, { signal });
await bundle.body.pipeTo(fileWritable);
const auditExport = await admin.audit.exportEvents({ environmentId: "env-1" }, "csv");
console.log(auditExport.requestId, auditExport.contentType);
```

## Time-plan administration

`client.admin.timePlans` exposes typed `TimePlan*` types for plan
drafts/revisions, previews, publication and retirement, runs, commands,
history, and annotation correction/redaction. Every call takes a company slug;
the server remains authoritative for allocations and command results.

```ts
import { type TimePlanDefinition } from "@haakco/custd-sdk";

const definition: TimePlanDefinition = {
  horizonMs: 60_000,
  blocks: [{ uuid: "block-1", semanticKey: "focus", title: "Focus", basis: "absolute" }],
};

const preview = await client.admin.timePlans.preview("acme", definition);
const plan = await client.admin.timePlans.create("acme", {
  planKey: "focus",
  name: "Focus",
  definition,
});
```

The typed clients are available in `v1.8.25` and later.

## Usage reporting

`client.admin.usage` reads the attributed usage for the authenticated tenant
through `GET /api/v1/admin/usage/me`. The tenant comes from the credential, so
the call never names a company slug. The system-admin `/usage` and `/usage/export`
surfaces are deliberately not exposed.

```ts
const report = await client.admin.usage.get({
  meterSlug: "events.ingested",
  start: "2026-09-01T00:00:00Z",
  end: "2026-10-01T00:00:00Z",
  limit: 200,
});
```

`report.totals` carries the per-meter totals and `report.rows` the per-window
detail. `report.containsProvisional` and `report.containsIncomplete` are the
server's own assessment, so a caller deciding whether a number is settled reads
them rather than assuming every row is final. An omitted `start`/`end` uses the
service default (the trailing 30 days) and an omitted `limit` uses
`USAGE_DEFAULT_LIMIT`; a limit outside `1..USAGE_MAX_LIMIT` rejects before a
request is sent.

## App usage

`client.appHosting.usage` reads what a hosted app used over the last hour, 6 or 24 hours, 7 or 30 days: CPU, memory, storage and network
for the whole app and each part, with its limits, deploys and restarts. `usageLive` reads what it uses right now. A reading that is missing is
left out, never zero.

`watchResourceUsage` reads live usage each time a new sample is due, until the signal aborts or the loop ends:

```ts
const read = (signal?: AbortSignal) => client.appHosting.usageLive(env, "standard", { signal });
for await (const live of watchResourceUsage(read, { signal, onError: console.error })) show(live);
```

With `onError` the watch goes on after a failed read; without it, the failed read throws. In React, use
`useAppHostingUsageLive` from `@haakco/custd-sdk-react`.

## How routes run

`client.analytics.getTelemetryRuntimeHealth` looks up to ten routes at once. The token needs `events.read`.

```ts
const { routes } = await client.analytics.getTelemetryRuntimeHealth({
  serviceName: "web",
  routes: [{ method: "GET", route: "/orders/{id}" }, { route: "/checkout" }],
});
```

- `telemetryCoverage` says how much Custd knows about a route. `errorRate` and `p95Ms` are absent when it cannot know
  them, never zero.
- `serverErrors` counts answers of 500 and above. For the errors themselves, list the error issues.
- To let a server send telemetry for one Site and do nothing else, create its OAuth client with `purposeProfile:
  OAUTH_PURPOSE_TELEMETRY` and that `siteUuid`.

In React, use `useTelemetryRuntimeHealth`.

## Own systems and stored metrics

A client's own hosts, nodes, workloads and containers that send OpenTelemetry metrics can be read without hosting an
app on Custd. The token needs `events.read`.

- `client.analytics.listTelemetrySystems` lists the systems, `listTelemetrySystemUsage` lists up to 50 with their usage and peaks.
- `getTelemetrySystemUsage` reads one system over a window, `getTelemetrySystemLive` what it uses right now, in the same types as app usage.
- `listTelemetryMetrics` and `listTelemetryMetricLabels` find the stored metrics and their label values, `queryTelemetryMetric` reads any of them as
  lines over time. When `omittedLines` is above zero, narrow the filters or group by fewer labels.
- `watchResourceUsage` also follows an own system: give it a read of `getTelemetrySystemLive`. In React, use `useTelemetrySystemLive`.

```ts
const { data } = await client.analytics.queryTelemetryMetric({
  metric: "system.cpu.time",
  aggregate: "rate",
  filters: [{ label: "host.name", value: "web-1" }],
  groupBy: ["state"],
});
```

Custd staff set how many metric series a company may store, from 100 to 1000000, with `client.admin.tenants.updateMetricSeriesLimit`.

## Auth-project admin helpers

`client.admin.authProjects` manages Custd projects, their environments, and the
application principals a directory holds, through `/api/v1/admin/auth-projects`:

- `createProject` / `listProjects` (pass the previous `nextAfter` as the `after` cursor)
- `createEnvironment`
- `listPrincipalSessions`, `revokePrincipalSession`, `revokePrincipalSessions`
- `revokePrincipalMembership`
- Apps (`/api/v1/admin/apps`): `createApp({ name, signIn? })` creates the
  project, its hosted environment and ingest destination in one call and
  requires `idempotencyKey` (repeat it to finish `app_setup_incomplete`);
  `listApps(after?)` and `getApp(slug)` report one `status` per app (codes in
  `APP_STATUSES`, `APP_REASON_CODES`, `APP_ERROR_CODES`);
  `createAppDeployCredential(slug)` returns a CI client that can deploy only that
  app (its secret is shown once), `listAppDeployCredentials(slug)` and
  `deleteAppDeployCredential(slug, clientId)`; `pauseApp`, `resumeApp`, `repairApp` and
  `setAppSignIn(slug, { mode, expectedRevision })` (modes in `APP_SIGN_IN_MODES`) require
  `idempotencyKey` (repeat it to finish `app_hosting_incomplete` or `app_repair_incomplete`)
- Authentication domain: `getEnvironmentAuthDomain`, `bindEnvironmentAuthDomain`,
  `mintEnvironmentAuthDomain`, `admitEnvironmentAuthDomain`, `retryEnvironmentAuthDomain`,
  `disableEnvironmentAuthDomain`, `releaseEnvironmentAuthDomain`, and the incident pin
  `setEnvironmentAuthDomainImageOverride` / `clearEnvironmentAuthDomainImageOverride`
- Realm branding: `setAuthProjectBrandLogo(projectId, environmentId, logo, filename?)` uploads a
  `Blob` as multipart `logo`; `clearAuthProjectBrandLogo` removes it.
  `setAuthProjectBrandFavicon` and `clearAuthProjectBrandFavicon` do the same for the browser-tab icon
- `listEnvironmentAppLinks` lists the environment's app item owner and share links
- Hosted app releases: `createAppRelease` (manifest files and routing),
  `uploadAppReleaseFile` (one file's raw bytes, sent as `application/octet-stream`),
  `verifyAppRelease`, `promoteAppRelease` and `listAppReleases`

An environment is served as a hosted app by the optional `hosting` section of
its desired state (`mode`, `capabilities`, `ingestTarget`); leaving it out keeps
the stored section. `getEnvironmentStatus` reports the derived `hosting.host`,
`hosting.origin` and, with `sign_in`, the `hosting.signIn` client.

Every call takes `RequestOptions`. A machine credential must name the platform
user it acts for in `owningUserUuid`, sent as `X-Custd-Owning-User-UUID`; Custd
validates the named user as a live member of the machine's own company. A human
administrator's own token subject is the actor and leaves it unset. The
operations Custd makes retry-safe (`createProject`, `revokePrincipalSession`,
`revokePrincipalSessions`) require `idempotencyKey` and reject an empty value
before a request is sent.

```ts
const creation = await client.admin.authProjects.createProject(
  { slug: "hosting-eu", name: "Hosting EU", environmentSlug: "production", identityMode: "isolated" },
  { owningUserUuid, idempotencyKey: "create-hosting-eu" },
);
```

Responses are typed: `AuthProjectCreation`, `AuthProjectListResponse`,
`ApplicationSessionInventory`, `ApplicationSessionRevocation` and
`ApplicationMembershipRevocation`.

## Admin Users

`client.admin.users` manages tenant administrator users. A user's global identity state and its
membership in one company are reported separately.

- `list({ companySlug?, role?, globalState?, membershipState?, welcomeStatus?, includeEnded?, includeDeleted? })`
- `get(userUuid, { companySlug?, includeEnded? })`, `create({ companySlug, email, roles })`,
  `update(userUuid, { roles }, companySlug?)`, `addMembership(userUuid, { companySlug, roles })`
- `disable(userUuid, { reason?, companySlug?, globalUser? })`, `enable(userUuid, { roles, companySlug?, globalUser? })`
- `softDelete(userUuid, companySlug, { reason })`, `restore(userUuid, companySlug, { reason })`
- `resetPassword(userUuid)` returns the queued notification (`messageUuid`, `deliveryUuids`), never a password;
  `retryWelcome(userUuid, { companySlug? })` re-sends the welcome message.
- `erase(userUuid)` permanently erases a platform user's personal data (system administrators only). It is
  refused with `user_last_system_admin`, `user_last_owner` or `user_last_project_owner` while the user is the
  final system administrator, company owner or project owner.

Roles are `ADMIN_USER_ROLES` (`tenant_admin`, `tenant_ingest_manager`, `tenant_analyst`).

## Workflow Timings

`client.admin.workflowTimings` records facts another system observed about its own work. Custd never runs,
schedules or retries that work; every append is idempotent through the caller's key.

```ts
await client.admin.workflowTimings.reconcileDefinition("acme", {
  workflowKey: "nightly-import",
  name: "Nightly import",
  steps: [{ stepKey: "fetch", name: "Fetch", nominalMs: 60_000 }],
});
const result = await client.admin.workflowTimings.appendObservation("acme", {
  workflowKey: "nightly-import",
  externalRunId: "run-42",
  idempotencyKey: "workflow-timing:nightly-import:run-42:run_started",
  fact: { kind: WORKFLOW_TIMING_FACT_KINDS.runStarted, occurredAt: new Date().toISOString(), run: { state: "running" } },
});
if (result.rejected > 0) throw new Error(result.results.find((item) => !item.accepted)?.errorCode);
```

A 200 answer is not a durable append: read `accepted` per result. `appendObservations` sends one bounded batch
(10,000 facts, 1 MiB); `correctObservation` supersedes an accepted fact via `supersedesFactUuid`. Reads:
`listDefinitions`, `getDefinition`, `listRuns({ workflowKey?, limit? })`, `getRun`, `getPrediction` (only a
`ready` expectation is a forecast; see `WORKFLOW_TIMING_STATES`), `getDurationHistory`, `getEvaluation`.
`rebuildRun` is the repair path when a run's `projectionStatus.pendingFacts` is above zero.

## Tenant administration

`client.admin.tenants` (system administrators) also reads and sets a tenant's data-space limits
(`getDataSpaceEntitlement`, `updateDataSpaceEntitlement`) and storage allowance
(`updateStorageLimit`). Deleting a tenant purges its data in the background; once that is finished,
`finalize(slug, companyId)` permanently removes it, taking its positive `companyId`.
`client.provisioning.dataSpaces.usage(parentCompanySlug?)` reports retained storage per data space,
and `client.provisioning.producers.get(clientId)` reads one producer.

## Analytics range query

`client.analytics.queryRange` reads a tenant's own events across an inclusive
date range of at most `ANALYTICS_MAX_RANGE_DAYS` days, with
`groupBy: "day"`. `buckets` carries each day's `count`/`source`/`complete` and
`rows` the capped detail. The per-day completeness is the server's assessment
and is surfaced unchanged.

```ts
const range = await client.analytics.queryRange({
  from: "2026-02-23",
  to: "2026-05-23",
  eventType: "page-view",
  limit: 10000,
  source: "auto",
  groupBy: "day",
});
```

SDKs never log signed URLs, raw personal data, export bytes, or
subject identifiers outside opaque IDs.

## Error capture in Expo and React Native

Import from `@haakco/custd-sdk/error-capture` in a mobile app. Metro does not remove unused code, so the
root entry would add the whole SDK to the bundle.

An app with no server relay of its own sends errors straight to Custd with a mobile error key (`site_mk_`), which is
safe to ship in an app. `MobileErrorCaptureClient` and `installReactNativeErrorCapture` come from
`@haakco/custd-sdk/mobile-error-capture`. Both error clients send a report again after no answer, 429 or 5xx, at most
three times. In a Cloudflare Worker they do so only when you pass `waitUntil` as the second argument.

Use `createErrorCaptureEvent({ error, mode }, { environment, release })` to
format a sanitized `ErrorCaptureEvent` for an application-authenticated relay.
It keeps only the exception type and bounded code basenames/line/column locations,
including Hermes and Metro bundle locations. Full paths, request data and user
context are excluded. The message is excluded too unless you pass
`includeErrorMessage: true`, which adds a scrubbed `message` that the relay sends
only when its own client has `includeErrorMessage` on. Scrubbing cannot recognize
names or street addresses. Without `eventId`, it needs no `crypto`, DOM,
`TextEncoder`, or fetch globals; the relay generates the ID and supplies its own
server-only Site credential. A relay calls Go `CaptureEvent`, PHP
`Client::captureEvent`, Python `capture_event` or, in Node,
`ErrorCaptureClient.captureEvent(event)`, which rejects an unknown field or an
unsafe value and reports the relay's own environment. Never put that credential in
the app or construct a collector envelope in application code.

`installNativeErrorCapture(errorUtils, capture)` accepts an injected React Native
`ErrorUtils`-shaped object and a capture callback. It chains the original handler
even if capture fails and returns cleanup that restores only its own handler.
The callback owns authenticated relay delivery and its session/concurrency bounds;
the installer does not create a queue, retry, persist, or modify native globals.
Caught React errors still belong in the application's error boundary. Native OS
crash capture is not provided by this JavaScript handler.

## Slow pages and queries

Set the secret `CUSTD_TRACE_KEY` (`site_tk_...`) on your server, and slow pages, slow queries and failing routes show in
Custd under **Logs and traces > Problems**. Without it, your code just runs. With a malformed key or server URL it runs
too, and `console.warn` says once that tracing is off. Import from
`@haakco/custd-sdk/tracing`, which is for servers: a browser or mobile bundle cannot import it.

Express or Connect:

```ts
import { createTracing, reportError, traceQuery } from "@haakco/custd-sdk/tracing";

const tracing = createTracing({ serviceName: "orders-api", environment: "production", release: "orders@1.4.0" });
app.use(tracing.middleware); // first

const sql = "select * from orders where id = $1"; // pg; use "mysql" for mysql2
const { rows } = await traceQuery("postgresql", sql, () => pool.query(sql, [id]));

app.use((error, _request, _response, next) => {
  void errors.captureException({ error, ...reportError(error) }); // joins the error to its trace
  next(error);
});
```

Cloudflare Workers, with the `nodejs_als` or `nodejs_compat` compatibility flag:

```ts
import { createTracing, nameRoute, traceQuery } from "@haakco/custd-sdk/tracing";

const tracing = createTracing({ serviceName: "shop" }); // reads the key from the Worker's own secrets

export default {
  fetch: tracing.wrapFetch(async (request: Request, env: Env, ctx: ExecutionContext) => {
    nameRoute("/orders/:id");
    const sql = "select * from orders where id = ?";
    const order = await traceQuery("sqlite", sql, () => env.DB.prepare(sql).bind(id).first()); // D1
    return Response.json(order);
  }),
  scheduled: (_event: ScheduledController, env: Env, ctx: ExecutionContext) =>
    tracing.runJob("Nightly", () => nightly(env), { env, ctx }),
};
```

Hono: name each request by its matched route, and wrap the app.

```ts
import { routePath } from "hono/route";

app.use(async (c, next) => {
  await next();
  if (c.res.status !== 404) nameRoute(routePath(c, -1));
});
export default { fetch: tracing.wrapFetch(app.fetch) };
```

- **Name routes by their template, never by the address.** Express gives the template. For a route in a mounted
  router it does so from version 2.3 of its `router` package, which Express 5 uses. With an older one that route is
  `unmatched`, as is one in a mounted application or in a router that is mounted twice: call `nameRoute("/orders/:id")`
  in its handler.
- A request without a name is `unmatched`.
- `recordQuery(system, sql, durationMs)` adds a query that you timed yourself. The systems are `postgresql`, `mysql`,
  `mariadb`, `sqlite` and `microsoft.sql_server`; for any other one only the time is sent.
- `runJob(name, work)` records a queued or scheduled job. It is slow from 10 times the limit. It has failed when it throws,
  unless BullMQ throws to move the job back to its queue.
- A sample of all requests is sent (`CUSTD_TRACE_SAMPLE`, 0.01), and every one that failed, reported an error or took
  `CUSTD_TRACE_SLOW_MS` (500) or longer, at most 120 of those a minute. The time ends when a fetch handler returns its
  response, so a body that is streamed after that is not in it.
- Custd never gets addresses, query values, headers, bodies, users or exception messages. Health checks are left out.
- A trace is sent once, in the background, with a two-second limit. If that fails it is lost, and nothing is sent for 30
  seconds. Workers do not promise shared memory, so there this pause and the limit of 120 are best effort.

## Durable workflows, app reviews and site copies

`client.workflows` runs durable workflows, `client.reviews` asks for a decision, and `client.appHosting.createSiteCopy`
makes a temporary copy of a WordPress site. `WorkflowHandler` answers the signed calls
that Custd makes to your app, and needs a result store in your own database.
[How to use them](https://github.com/haakco/custd-sdk/blob/main/docs/workflows.md).

## The visitor's address (hosted apps)

Custd sends each request to a hosted app with a signed `X-Custd-Visitor-Address` header. Check it, and fall back to
`X-Forwarded-For` read past the platform's proxies. [Both ways explained](https://github.com/haakco/custd-sdk#the-visitors-address-hosted-apps).

```ts
import {
  CUSTD_VISITOR_ADDRESS_HEADER,
  custdForwardedVisitorAddress,
  verifyCustdVisitorAddress,
} from "@haakco/custd-sdk";

const address =
  verifyCustdVisitorAddress({
    publicKey: process.env.CUSTD_VISITOR_PUBLIC_KEY,
    environmentId: process.env.CUSTD_ENVIRONMENT_ID,
    header: req.headers[CUSTD_VISITOR_ADDRESS_HEADER.toLowerCase()],
  }) ?? custdForwardedVisitorAddress(req.headers["x-forwarded-for"]?.toString(), process.env.CUSTD_TRUSTED_PROXY_CIDRS);
```

## Local development tunneling (`custdctl apps dev`)

Webhook and durable job URLs that target `localhost` are tunneled over the open `custdctl apps dev` WebSocket, so no
public URL is needed locally. The request path comes from your declared `localhost` URL and the port comes from
`apps dev`. If multiple developers share a dev environment, the last-connected developer wins.

Alert and app notification webhooks carry `X-Custd-Signature` and `X-Custd-Timestamp` instead: check those with
`verifyCustdNotificationSignature`.

Verify the raw request body with `verifyCustdSignature` before parsing JSON:

```ts
import { CUSTD_JOB_SIGNATURE_HEADER, verifyCustdSignature } from "@haakco/custd-sdk";

const ok = verifyCustdSignature({
  secret,
  header: req.headers[CUSTD_JOB_SIGNATURE_HEADER.toLowerCase()], // or CUSTD_WEBHOOK_SIGNATURE_HEADER
  body: rawBody,
});
```
