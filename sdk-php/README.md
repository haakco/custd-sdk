# custd SDK (PHP)

Ingestion client with retry, batching, and optional queue storage.

`FileQueueStore` is safe for a single PHP process per queue file path. Do not share the same queue file between concurrent workers; use one queue file per worker or `MemoryQueueStore` for request-local buffering.

## Compatibility

Release `v1.0.0` targets the canonical ingest endpoint
`POST /api/v1/events`. The legacy `POST /v1/events` path is not supported.
This SDK was not released against the legacy path, so there is no compatibility
alias or deprecation window.

## Install

`haakco/custd-sdk` is the root package of the public monorepo. We do **not** use
Packagist — install via a Composer VCS repository pointing at the GitHub repo:

```json
{
  "repositories": [
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk" }
  ],
  "require": {
    "haakco/custd-sdk": "^3.0"
  }
}
```

```bash
composer require haakco/custd-sdk:^3.0
```

The repo is public, so no Composer auth token is required.

## Usage

```php
<?php

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\FileQueueStore;

$client = new CustdClient("http://localhost:8087", "<token>", [
    "retry" => ["max_attempts" => 3],
    "batch" => ["max_batch_size" => 25],
    "queue" => [
        "enabled" => true,
        "store" => new FileQueueStore(__DIR__ . "/custd-queue.json"),
    ],
]);

$client->track([
    "eventUuid" => "...",
    "eventTypeSlug" => "page-view",
    "schemaVersion" => "1.0.0",
    "timestamp" => gmdate(DATE_RFC3339),
    "sessionId" => "...",
    "anonymousId" => "...",
    "companySlug" => "acme",
    "context" => [
        "page" => ["url" => "https://example.com"],
        "device" => ["type" => "desktop"],
        "locale" => "en-US",
        "timezone" => "UTC",
        "ip" => "127.0.0.1",
    ],
    "payload" => ["example" => true],
]);

$client->flush();
```

OAuth2 producer client:

```php
$client = new CustdClient("http://localhost:8087", null, [
    "oauth" => [
        "client_id" => "producer-client",
        "client_secret" => getenv("CUSTD_CLIENT_SECRET"),
        "token_url" => "http://localhost:4444/oauth2/token",
        "audience" => "custd",
        "scopes" => ["events.write"],
    ],
]);
```

Provisioned producer bundle (no manual OAuth mapping):

```php
// $producer is the ProvisionedProducer that provisioning()->provisionProducer() returned.
$client = CustdClient::fromProvisionedProducer($producer);
$client->track([
    "eventTypeSlug" => "order.completed",
    "schemaVersion" => "1.0.0",
    "companySlug" => $producer->companySlug,
    "context" => ["device" => ["type" => "server"]],
    "payload" => ["orderTotal" => 42],
]);
```

Use `CustdClient::redactedProvisionedProducer($producer)` to show the bundle
on a dashboard without exposing the client secret.

Dogfood producers can use `CustdClient::createDogfoodEvent`:

```php
$event = CustdClient::createDogfoodEvent([
    "eventTypeSlug" => "dogfood.producer.metric",
    "schemaVersion" => "1.0.0",
    "companySlug" => "haakco",
    "sourceSystem" => "vorrent",
    "sourceCompany" => "haakco",
    "environment" => "production",
    "correlationId" => "run-123",
    "payload" => ["metric" => "media_cache.queue_depth", "value" => 7],
    "strictPayloadKeys" => true,
]);
```

`strictPayloadKeys` throws if the dogfood sanitizer would drop payload keys such
as `token`, `password`, `signedUrl`, `environment`, or `sourceSystem`.

Awthy managed-audit producers should use the dedicated DTOs so event shape
and server context stay consistent across consumers:

```php
use HaakCo\Custd\Awthy\AwthyAuditEvent;

$client->track(AwthyAuditEvent::fromArray("acme", "store-123", [
    "storeHostnameHash" => "sha256:1111111111111111111111111111111111111111111111111111111111111111",
    "localAuditEventId" => "evt-local-1",
    "localAuditEventUuid" => "01957abc-0000-0000-0000-000000000001",
    "eventType" => "totp_enabled",
    "actor" => ["type" => "admin", "wordpressUserIdHash" => "sha256:2222222222222222222222222222222222222222222222222222222222222222", "anonymized" => true],
    "action" => "totp_enabled",
    "target" => ["type" => "wordpress_user", "referenceHash" => "sha256:2222222222222222222222222222222222222222222222222222222222222222", "anonymized" => true],
    "outcome" => "success",
    "source" => "wpauth",
    "reasonCategory" => "account_security",
    "stream" => "interactive",
    "severity" => "info",
    "occurredAt" => "2026-06-10T00:00:00Z",
])->toArray());

$client->flush();
```

Use `AwthyAuditEvent::managedReportingPayload()` for WooCommerce/business-flow
events. It enforces the 1.1 reporting allow-list for `flow`, `woocommerce`,
`actor`, `target`, `targets`, and `correlations` before the event leaves the
SDK.

```php
$client->track(AwthyAuditEvent::managedReportingPayload("acme", "store-123", [
    "storeHostnameHash" => "sha256:1111111111111111111111111111111111111111111111111111111111111111",
    "localAuditEventId" => "evt-local-1",
    "localAuditEventUuid" => "01957abc-0000-0000-0000-000000000001",
    "eventType" => "woocommerce_checkout_step",
    "actor" => ["type" => "customer", "wordpressUserIdHash" => "sha256:2222222222222222222222222222222222222222222222222222222222222222", "anonymized" => true],
    "action" => "checkout_payment_method_selected",
    "target" => ["type" => "woocommerce_checkout", "referenceHash" => "sha256:3333333333333333333333333333333333333333333333333333333333333333", "anonymized" => true],
    "outcome" => "success",
    "source" => "awthy_woocommerce",
    "reasonCategory" => "account_security",
    "stream" => "interactive",
    "severity" => "info",
    "occurredAt" => "2026-06-10T00:00:00Z",
    "flow" => ["family" => "secure_checkout", "step" => "payment_method_selected", "correlationHash" => "sha256:4444444444444444444444444444444444444444444444444444444444444444", "sequence" => 3],
    "woocommerce" => ["checkoutFlow" => "classic", "paymentGatewayHash" => "sha256:5555555555555555555555555555555555555555555555555555555555555555"],
])->toArray());
```

`companySlug` is optional on an event: Custd uses the credential's own company, and refuses a different
one. `acting_company_slug` does not apply to events. `context.device.type` is required.

The SDK rejects plaintext non-local Custd/token URLs. Localhost HTTP is allowed for development.

### Deprecations

- **Synchronous retry backoff.** The retry loop sleeps in-thread by default. In
  request-time contexts that must not stall (e.g. a WordPress page hook), pass a
  non-blocking sleeper to opt out of in-thread backoff:

  ```php
  new CustdClient($baseUrl, $token, [
      "retry" => ["sleeper" => static fn (int $delayMs) => null],
  ]);
  ```

## Send an error report again

After no answer, 429 or 5xx, the result of an error capture has a `resend`. The SDK does not send it by itself, because
PHP can only wait inside the request. Put it on your queue; it does not hold the Site key. The Laravel package can do this
for you.

```php
$result = $errors->captureException(new CaptureRequest($error));
if ($result->resend !== null) {
    $queue->later($result->resend->delaySeconds, $result->resend);
}

// In the queue worker. Its result has the next `resend`, until the third one failed.
$result = $errors->resend($resend);
```

## Slow pages and queries

Laravel applications only set `CUSTD_TRACE_KEY`: see the [Laravel package](../laravel-package/README.md#slow-pages-and-queries).
In other PHP applications, record each request yourself:

```php
use HaakCo\Custd\Tracing\Client;
use HaakCo\Custd\Tracing\Config;
use HaakCo\Custd\Tracing\Outcome;

// Reads CUSTD_TRACE_KEY, CUSTD_TRACE_SAMPLE, CUSTD_TRACE_SLOW_MS and CUSTD_API_URL. Null without a key.
// Throws an InvalidArgumentException when the key or the server URL is not valid.
$config = Config::fromEnv('orders-api', environment: 'production', release: 'orders@1.4.0');
if ($config !== null) {
    $traces = new Client($config);
    $trace = $traces->start($_SERVER['HTTP_TRACEPARENT'] ?? null);

    // After each query, with the time it took. Its values are taken out before anything is sent.
    $traces->recordQuery($trace, 'postgresql', $sql, $durationMs);

    // When the request ends: the route template, never the address.
    $delivery = $traces->finish($trace, Outcome::request('GET', '/orders/{order}', 200));

    // After the response is out. Null means that this trace is not one to send.
    if ($delivery !== null) {
        $traces->send($delivery);
    }
}
```

A sample of all requests is sent (`CUSTD_TRACE_SAMPLE`, 0.01), and every one that failed, reported an error or took
`CUSTD_TRACE_SLOW_MS` (500) or longer. `send()` tries once and never throws. After a failure, or a send that took longer than half a second, it sends nothing
for 30 seconds, because your process waits for each send. Use `Outcome::job()` for a queued job, which is slow from 10 times the limit, and `HealthPath::matches()` to skip
health checks. When you capture an error, `$traces->reportError($trace)` keeps the trace and gives the `traceId` and
`spanId` for it. Keep one
`Client` for the whole process, because it limits how many slow and failed traces are sent each minute.

## WordPress Plugin

WordPress sites can use the first-party plugin under `wordpress-plugin/`. It
wraps this PHP SDK, registers redacted login/registration/post-status/heartbeat
events, and consumes the `CUSTD_WP_*` env block printed by the SDK setup helper.

Install the root SDK package through Composer VCS. The WordPress plugin is
included under `vendor/haakco/custd-sdk/wordpress-plugin/`:

```json
{
  "repositories": [
    {
      "type": "vcs",
      "url": "https://github.com/haakco/custd-sdk"
    }
  ],
  "require": {
    "haakco/custd-sdk": "^3.0"
  }
}
```

For Composer installs, symlink `vendor/haakco/custd-sdk/wordpress-plugin/` into
`wp-content/plugins/custd/` before activating the plugin so it can still reach
the root `vendor/autoload.php`. Raw GitHub source ZIPs are not standalone plugin
artifacts; ZIP installs need a built release artifact with Composer dependencies
included.

Authy/WPAuth managed audit reporting uses the dedicated Awthy DTOs above and
Authy's export subsystem. The generic WordPress plugin does not implement
Authy paid gates, audit export destinations, or privacy-erasure propagation.

## Browser Site Admin Helpers

Server-side admin code can use `$client->adminSites()` to create, list, get,
update, delete, and rotate browser tracker Sites. Requests and answers are typed
DTOs under `HaakCo\Custd\Admin\Site`. `create()` returns the public write key
once. `list()` and `get()` return `Site` metadata, which has no write-key field.
`rotateWriteKey()` returns the replacement write key once; update tracker config
and stop using the old key after rotation.

## Site Domain Admin Helpers

Use `$client->adminSiteDomains()` to claim a host for a Site (`create()`),
prove control of it (`verify()`), ask for an audit (`requestAudit()`), read its
findings (`listFindings()`), and remove it (`delete()`). Every result is a typed
DTO under `HaakCo\Custd\Admin\SiteDomain`. Auditing an unverified domain
throws `AdminProblemException` whose `problem->code` is
`SiteDomainClient::NOT_VERIFIED_CODE`. A system administrator passes the tenant
as the optional `$companySlug` argument.

Each domain also carries `checks`: its uptime status, last check, certificate
expiry and warming measurements, and any open outage. `setCheckMode()` takes
`SiteCheckMode::UPTIME` (the default), `SiteCheckMode::WARM` (also keeps the home
page and top pages warm; `checks->warming->pages` lists them) or `SiteCheckMode::PAUSED` (no requests at all; set it when you
stop a site, so nothing wakes it). `listIncidents()` returns the domain's recent
outages.

Each finding carries a `remedy`: what the fix changes (`SiteRemedyKind`),
the element, and for some rules `generated` code to copy, and `recheckable`
when a one-page recheck can confirm the fix. The page tools read
`getPageFacts()`, queue `requestPageRecheck()` (poll `getPageRecheck()`, or
`listPageRechecks()` for up to `PAGE_RECHECK_READ_LIMIT` at once), check
draft HTML with `checkPage()` and test crawler access with `testRobots()`
(omit `robotsTxt` to read the live file). `listSearchRows()` pages through one
search dimension; `unavailable` names providers that cannot report it, which is
not zero traffic. `requestSearchInspection()` and `listSearchInspections()`
run Google URL Inspection. `getProjectContext()` and `setProjectContext()` hold
a Site's brands, competitors and markets. Missing measurements decode as
`null`, never `0`. Refusals carry `SiteDomainClient::PAGE_NOT_ON_DOMAIN_CODE`,
`PAGE_RECHECK_LIMIT_CODE` and the `SEARCH_INSPECTION_*_CODE` constants.

`enableIndexNow()` returns the key file to serve; `verifyIndexNow()` checks it
(a failed check is `lastCheckFailure`, not an error), `submitIndexNow()` queues
changed URLs, `getIndexNow()` shows daily use and submissions, and
`disableIndexNow()` turns it off. Refusals carry the `INDEXNOW_*_CODE`
constants.

### A credential for one site (WordPress plugin, hosting environment)

A server that already holds a producer-provisioning credential (a broker) mints
one credential per site, and Custd creates the Site for it:

```php
use HaakCo\Custd\Provisioning\Client;
use HaakCo\Custd\Provisioning\ProvisionProducerRequest;

$issued = $broker->provisioning()->provisionProducer(new ProvisionProducerRequest(
    companySlug: 'acme',
    producerSlug: 'store-123-site',
    displayName: 'Store 123',
    scopeTemplate: Client::SCOPE_TEMPLATE_SITE_INSIGHTS,
));
```

The returned `$issued->clientId` and `$issued->clientSecret` (shown once) get a token with `site_domains.manage`. With
it, `create(CreateSiteDomainRequest::forOwnSite('www.example.com'))` and
`list()` work on that Site without naming it; every other domain operation works
as above, and another Site's domain answers as not found. Repeating the
provisioning call keeps the same Site; revoking the producer removes the Site and
its domains. A tenant administrator can instead bind a credential to an existing
Site with `adminOAuthClients()->create(new OAuthClientCreateRequest(...,
purposeProfile: OAuthClient::PURPOSE_SITE_INSIGHTS, siteUuid: $siteUuid), $idempotencyKey)`.

A host that proves domain ownership itself (a TXT challenge, registrar control or
managed DNS) mints with `Client::SCOPE_TEMPLATE_SITE_INSIGHTS_ATTESTING` instead,
once a Custd system administrator has granted its broker `site_domains.attest`.
That credential calls `attest($domainUuid)` to mark a domain of its Site, and its
subdomains, as verified without the Custd record (`ownership->verifiedBy` is
`attested` and `ownership->attestation` names the credential and time), and
`unattest($domainUuid)` to withdraw it.

The credential that owns a Site can enable browser collection on a verified
domain with `convergeBrowserCollector($domainUuid, SiteBrowserCollectorRequest::enable('production'))`.
Use the returned Site UUID, browser key, environment and allowed HTTPS origin in
the browser tracker. Repeating setup returns the same key. Call the same method
with `SiteBrowserCollectorRequest::disable()` to withdraw the browser key while
keeping the Site and its history.

A reseller that keeps its customers' Sites in its own tenant sends one Site's
finding and outage alerts to the customer with
`setAlertDestination($siteUuid, 'owner@customer.example')` (a site-bound
credential passes `null` for its own Site); `setAlertDestination($siteUuid, null)`
sends them back to the tenant's destinations, and `getAlertDestination()` reads it.

Search performance comes from the client's own Google Search Console and Bing
Webmaster Tools properties. `getSearchAccount()` says which providers this
deployment can import from and the Google service account email to add as a
(Restricted) user on the property. `connectSearch($domainUuid,
SiteSearchProvider::BING, 'https://www.example.com/', $bingApiKey)` connects a
domain (Google takes no key; the key is never returned), and a provider the
deployment cannot import from throws `AdminProblemException` with
`SiteDomainClient::SEARCH_NOT_CONFIGURED_CODE`. `getSearchPerformance($domainUuid,
$days)` returns each connection's import state, per-provider totals and the top
pages and queries (28 days by default), each source's `previous` window totals
(`null` when nothing was imported before the window) and `daily` totals, and the
`strikingDistance` queries averaging position 5 to 20; `disconnectSearch()` removes
a connection and its imported numbers.

`getReport($domainUuid)` returns the client report (uptime, certificate, latest
speed per profile, search and open findings) without verification or connection
details. `getUptimeHistory($domainUuid, $responseDays)` returns the 24-hour, 7-day
and 30-day windows, ninety daily bars and hourly response times (1 to 90 days, 7
by default); `getLighthouseHistory($domainUuid, $days)` returns the scheduled
desktop and mobile runs (1 to 30 days, 7 by default), failed runs included. A
measurement Custd does not have, such as a day without checks or an unscored
category, is `null`, never zero. `createReportShare($domainUuid, new
SiteReportShareRequest(30))` returns the share and its token once;
`listReportShares()` lists live shares without tokens and
`revokeReportShare($domainUuid, $shareUuid)` ends one.

`getReport($domainUuid, template: SiteReport::TEMPLATE_EXECUTIVE, days: 14)` picks
the report layout and search window. `saveReport($domainUuid, new
SavedSiteReportRequest('November', SiteReport::TEMPLATE_EXECUTIVE, 14))` keeps a
built report under a name (`listSavedReports()`, `getSavedReport()`,
`replaceSavedReport()`, `deleteSavedReport()`; at most 20 per domain), and
`new SiteReportShareRequest(30, $reportUuid)` shares a saved report instead of the
live one. `listAuditPages($domainUuid, $offset, $limit)` pages through the crawled
URLs, `getAuditDelta()` returns the findings the latest audit raised, raised again
and found fixed, and `setLighthousePages($domainUuid, $urls)` /
`getLighthousePages()` choose up to five extra pages for Lighthouse;
`getLighthouseHistory($domainUuid, url: $pageUrl)` reads one of them.
`getFindingSearchImpact($domainUuid, $findingUuid, $days)` compares a fixed
finding's page clicks and impressions before and after the fix (an insufficient
window has `null` numbers), and `getSearchValue($domainUuid, ['signup'], $days)`
joins search pages to the analytics goals credited to their landings. A report or
Lighthouse history from a 3.46.0-era server has a `null` `template` or `url` and
no `pages`.

Focused clients hang off the same client. `rankings()` tracks keyword
positions from Search Console (`getRankings()`, `trackKeyword()`,
`updateTrackedKeyword()`, whose request keeps the stored alert position when
`notifyPosition` is null, `untrackKeyword()`); a day the domain did not rank has a
`null` position, and once the tenant joins the shared search pool a keyword the
pool holds carries its `pool` band. `accessLogs()` reads `getTraffic()` and
`getAIVisibility()` over UTC days, and a system administrator can
`replayAccessLogHour($hourStart)`. `webData()` reads a Site's `getWebDomains()`,
`listWebPages()`, `getReferringDomains($domain, $siteUuid)` (per-source link
totals, Common Crawl authority, referring and lost domains; a count a source did
not report is `null`, never zero), `getTopicTrends()` and `getContentGap()` and
keeps its keyword lists (`listKeywordLists()`, `saveKeywordList()`,
`deleteKeywordList()`, `getKeywordClusters()`); clusters carry Bing keyword
research in `demand` (`SiteKeywordDemandState`) and a list its `related`
keywords, both `null` from an older server. `searchPool()` is tenant-wide:
`getSearchPool()` reports the `termsVersion` a join must accept, and
`setSearchPool(true, $setting->termsVersion)` joins (joining without a version
throws `InvalidArgumentException` before any request;
`SiteSearchPoolClient::SEARCH_POOL_TERMS_VERSION` is the version current at this
release) while `setSearchPool(false, null)` leaves the shared search
pool, and `listSearchPoolQueries($search, $limit)` reads its k-anonymous query
bands once joined (`SEARCH_POOL_NOT_JOINED_CODE` before). `campaignLinks()`
keeps a domain's saved UTM links (`listCampaignLinks()`, `createCampaignLink()`,
`archiveCampaignLink()`). `statusPage()` publishes the
public status page of a domain's Site (`getSettings()`, `preview()`, `publish()`,
`unpublish()`, `postUpdate()`); `SiteStatusPagePublication::publicUrl($panelOrigin)`
builds the shareable link, `https://custd.com/status-page#<publicKey>` in
production, and customers subscribe to updates on that page. `nextActions()` reads what to do next: `forDomain()`
returns the status, one plain headline and the three most important actions in
Custd's fixed order (`SiteNextAction::KIND_*`; show an unknown kind by its title
and why), `portfolioSummary()` every domain's status and first action, worst
first, and `SiteReport::$nextActions` are the same three.
`SCOPE_TEMPLATE_SITE_INSIGHTS_READ` provisions a credential that reads only
these two calls. `analytics()` connects a domain to GA4 (`connectGA4($domainUuid,
$propertyId)`, `disconnectGA4()`) and `getAnalytics()` reads its landing pages,
key events and channels. `export()` reads everything Custd keeps about a domain
(`getExport()`, schema `SiteInsightsExport::SCHEMA`) and pages its daily search
metric rows (`listSearchMetrics($domainUuid, $offset, $limit)`, up to 10000).
`getPageSearchQueries($domainUuid, $url)` reads what one page ranks for, title
options and pages that could link to it; `retrySearch($domainUuid, $provider)`
imports a failing search connection again; and a system administrator reads
every scheduled task's state with `getSiteInsightsTasks()`. Refusals carry the `*_CODE` constants on the client that
made the call.

`checkPage()` takes an optional `previousUrl` and `phrase` on
`SitePageCheckRequest` and then returns the draft's `slug`, `redirect` and
`phrase`; `scope: SitePageCheckRequest::SCOPE_CONTENT` checks body content only
and returns the `checkedRules`; page facts carry `shareImage` and `faqSchema`. `compareWording()`
measures two drafts as the `content.near-duplicate` rule does; `sharedPercent` is
`null` when the texts were too short to compare. `comparePageWording(domain, firstUrl, secondUrl)`
reads the last saved observations of two pages on the verified domain. It includes each page's
state and observation time when known, and omits a comparison for unread or unavailable pages.

## Event schemas

`$client->schemas()` registers and manages the tenant's event schemas on the schema registry
(`/api/v1/schemas`). The credential names the tenant, so no slug is supplied:

```php
use HaakCo\Custd\Schemas\DryRunSchemaRequest;
use HaakCo\Custd\Schemas\EventSchemaRegisterRequest;

$check = $client->schemas()->dryRun(new DryRunSchemaRequest(
    "courib.delivery.created", "1.1.0", "Delivery created", '{"type":"object"}',
));
$client->schemas()->register(new EventSchemaRegisterRequest(
    "courib.delivery.created", "Delivery created", "1.1.0", '{"type":"object"}',
));
$client->schemas()->listVersions("courib.delivery.created");
```

`validate()`, `infer()`, `activate()`, `enable()`, `disable()` and `disableEventType()` cover the
rest of the routes.

## Workflow timing imports

With a client configured for the Admin API and an authorized tenant credential:

```php
$result = $client->adminWorkflowTimings()->appendBatch('acme', $observations);
$result->requireAccepted();
```

Pass the complete import, including histories larger than 512 facts. The SDK
splits requests at 10,000 observations or 1 MiB of encoded JSON, whichever comes
first, and keeps result indexes relative to the original input. Each chunk
commits independently. If a request fails, replay with the same idempotency keys;
do not regenerate keys or discard already-observed history.

## Declaring an environment

One credential serves every environment, so sending from `dev`, a preview build,
or a local machine needs no extra provisioning:

```php
$client = new CustdClient($baseUrl, $token, ["environment" => "dev"]);

// Per event, when this one came from somewhere else.
$client->track([...$event, "environment" => "preview-pr-9"]);
```

The value is sent as the reserved `custd.environment` label; writing that label
through `labels` is rejected. It must be lowercase letters, digits and hyphens, at
most 32 characters, and `unclassified` is reserved. A tenant may restrict a
credential to a set of environments, in which case a declaration outside that set
is rejected by the API.

## Dev smoke test (Hydra)

Requires dev stack running with Hydra using JWT access tokens and ingest-api configured with `AUTH_JWKS_URL`.

```bash
export AUTH_JWKS_URL="http://localhost:4444/.well-known/jwks.json"
cd sdk-php
composer run smoke:dev
```

The smoke test uses `scripts/dev-hydra-token.sh` and `scripts/dev-seed-core.sh` to create a dev OAuth client and seed core tables (company, device type, event type, schema).

To run all SDK checks, use `mise exec -- just check` from the repository root.

## Lifecycle administration

The PHP SDK exposes typed admin clients for the five lifecycle
namespaces. Forward-only: no deprecated aliases.

```php
// Tenant storage: list/create/get/revoke, typed under Admin\TenantStorage; create takes no fields.
$locations = $client->adminTenantStorage()->list();

// Subject exports: queue, read, cancel and stream one artifact scope into a writable stream, verified against
// the server's length and SHA-256 (an expired one answers 410 Gone).
$exp = $client->adminSubjectExports()->create(new SubjectExportCreateRequest(
    idempotencyKey: "acme-2026-07-31",
    opaqueSubjectId: "subject-7f3b",
    scope: SubjectExportScope::BOTH,
), companySlug: "acme");
$bundle = fopen('subject-export.bundle', 'wb');
$download = $client->adminSubjectExports()->download($exp->id, SubjectExportScope::PORTABILITY, $bundle, "acme");

// Physical erasures: NO cancel/retry. A force that could not run names the safe next action.
$force = $client->adminPrivacyErasures()->force($erasureUuid);
$next = $force->safeNextAction;

// Retention policies: list/get/upsert/delete + preview/apply/listRuns (page with limit/offset).
$runs = $client->adminRetention()->listRuns("acme", limit: 50);

// Offboarding: full request lifecycle + schedules, typed under Admin\Offboarding.
$sched = $client->adminOffboarding()->schedule(new OffboardingScheduleRequest(
    effectiveAt: "2026-12-31T00:00:00Z",
    gracePeriodDays: 7,
    reason: "contract_end",
    tenantSlug: "acme",
));
```

## Typed operator, app and ingest clients

Each client below takes and returns named DTOs from the namespace beside it, and
a system administrator names the tenant with the optional `companySlug` argument
where the route accepts one.

- Hosted apps: `adminApps()`. App data from a hosted app's server side:
  `appProfile($accessToken)` and the credential-free `publicReads()`: a published
  status page and its email
  subscriptions (`statusPage()`, `subscribeToStatusPage()`,
  `confirmStatusPageSubscription()`, `unsubscribeFromStatusPage()`), a monitor's
  reports with its report path and write token (`submitSiteHeartbeat()`,
  `submitPrivateUptime()`, `getPrivateUptimeWork()`), a mobile app's error with its
  mobile key (`submitMobileError()`), and an AI settings owner
  session from a handoff `adminSiteDomains()->ai()->createOwnerHandoff()` issued
  (`redeemSiteAIOwnerHandoff()`, then `getSettings()`, `setSettings()`,
  `setConsent()`; keep `$session->origin`, `$session->handle` and
  `$session->binding()` server-side and `resumeSiteAIOwnerSession()` on a later
  request).
- People and access: `adminUsers()`, `adminImpersonation()`, `adminClientSetup()`,
  `adminStorage()`, `adminOAuthClientAdmissions()`, `adminMachineAccess()`.
- Measurement, plans and models: `adminMeasurementWork()`, `measurement()`,
  `adminTimePlanOperations()`, `adminUncertaintyModels()`.
- Reporting and analytics: `adminReportingGenerations()`, `reportingData()`,
  `adminAccountingEvidence()`, `analyticsReads()` (event overview and telemetry
  traces, logs, service health and saved queries), `reporting()->previewDraft()`.
- The company's own help tickets with Custd: `accountHelp()`.
- Operations: `adminOperations()`, `adminSchemaActions()`, `adminEventConfig()`,
  `adminEnvironmentPolicy()`, `adminPrivacy()`, `adminErrorIssues()`,
  `adminManagedAudit()`, `adminSystemUsage()`, `adminMCPApprovals()`.
- Email and notifications: `adminEmailRelay()`, `adminNotifications()`,
  `adminCampaignEmail()`. Import contact fields with `importContactsCSV($company, $csvBytes)`.
  A refused batch applies no rows and throws `CampaignContactCSVImportException` with typed
  row refusals and the support request ID. CSV imports leave consent unchanged.
  `exportContactsCSV($company, $after)` returns the original CSV bytes and a `nextAfter` cursor
  for the next page, or null at the end. Use `listAudienceSegments($company)` and
  `createAudienceSegment($company, $draft)` for saved audiences with typed contact predicates.
- Ingest: `ingestOperations()` (monitoring, diagnostics, cleanup plans and jobs)
  and `collectEvent()` / `collectEvents()` for the public browser collector. A
  system administrator's cleanup jobs act for the `acting_company_slug` client
  option, which is sent as `X-Custd-Effective-Company` on the cleanup-job calls.
  `storefronts()` sends the same option as the `companySlug` query on every
  billing call that takes one: all but the capacity offer.

`appProfile($accessToken)->createAccountEntry()` obtains a one-use ticket that
opens hosted account settings, with a link back to `returnPath` on the app.
POST the ticket as a form field to `actionUrl` in the same tab; keep it out of
URLs and logs. A refusal throws `AppAccountEntryException` with its status.

```php
use HaakCo\Custd\App\AppAccountEntryRequest;

$entry = $client->appProfile($accessToken)->createAccountEntry(new AppAccountEntryRequest(
    issuer: 'https://auth.example.com',
    applicationOrigin: 'https://app.example.com',
    returnPath: '/mine',
));
// Render <form method="post" action="$entry->actionUrl"> with a hidden "ticket" field.
```

`appProfile($accessToken)->read()` and `update()` carry the member's
`ApplicationProfileAddress` and `phoneNumberVerified`. An empty `ProfileValue`
clears an optional field and an all-empty address clears the address; Custd
derives `formatted` on read. `ApplicationIdentityClaims::fromPayload()` reads a
userinfo response or a verified ID token payload into typed standard claims
(`SCOPE_EMAIL`, `SCOPE_PHONE` and `SCOPE_ADDRESS` name the opt-in scopes).

## Machine access and request IDs

`adminMachineAccess()` sets what the company's machine credentials may do per feature area.
The policy only narrows a client's scopes, never widens them. A blocked call throws
`AdminProblemException` (or the reporting and analytics `RequestException`, whose `problem`
holds the same data) with `Problem::MACHINE_ACCESS_BLOCKED_CODE` and a `machineAccess` block.

```php
use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\MachineAccess\MachineAccessAreaSetting as Area;
use HaakCo\Custd\Admin\MachineAccess\MachineAccessCompanyUpdateRequest;
use HaakCo\Custd\Admin\MachineAccess\MachineAccessMachineUpdateRequest;
use HaakCo\Custd\MetadataRecorder;
use HaakCo\Custd\Problem;

$access = $client->adminMachineAccess();
$access->update(new MachineAccessCompanyUpdateRequest(areas: [new Area('privacy_erasure', 'blocked')]));
$access->updateOverride('ci-deploy', new MachineAccessMachineUpdateRequest([new Area('reporting', 'allowed')]));
$effective = $access->getEffective('ci-deploy'); // per area: allowed, decidedBy

$recorder = new MetadataRecorder();
try {
    $recorder->record(fn () => $client->adminReportingPacks()->listDrafts());
} catch (AdminProblemException $error) {
    if ($error->problem->code === Problem::MACHINE_ACCESS_BLOCKED_CODE) {
        echo $error->problem->machineAccess?->blockedBy; // company, machine or support_automation
    }
    echo $error->requestId; // quote it in a support request
}
echo $recorder->requestId;
```

`MetadataRecorder::record()` captures the `X-Request-Id` of every answer made inside the call,
refusals included. A custom transport reports it by returning `headers` with its answer. Every
refusal exception carries `requestId`: the `X-Request-Id`, else the flat envelope's `requestId`,
else the problem's `traceId`.

## Time-plan administration

`$client->adminTimePlans()` exposes typed, readonly `TimePlan` DTO classes for
plan drafts/revisions, previews, publication and retirement, runs, commands,
history, and annotation correction/redaction. Every call takes a company slug;
the server remains authoritative for allocations and command results.

```php
use HaakCo\Custd\Admin\TimePlan\Definition;
use HaakCo\Custd\Admin\TimePlan\DefinitionBlock;
use HaakCo\Custd\Admin\TimePlan\DraftRequest;

$definition = new Definition(
    horizonMs: 60_000,
    blocks: [new DefinitionBlock(
        uuid: "block-1", semanticKey: "focus", title: "Focus", basis: "absolute",
    )],
);

$preview = $client->adminTimePlans()->preview("acme", $definition);
$plan = $client->adminTimePlans()->create("acme", new DraftRequest(
    planKey: "focus", name: "Focus", definition: $definition,
));
```

The typed clients are available in `v1.8.25` and later.

## Usage reporting

`$client->adminUsage()` reads the attributed usage for the authenticated tenant
through `GET /api/v1/admin/usage/me`. The tenant comes from the credential, so
the call never names a company slug. The system-admin `/usage` and `/usage/export`
surfaces are deliberately not exposed.

```php
$report = $client->adminUsage()->get(new \HaakCo\Custd\Admin\Usage\Query(
    meterSlug: "events.ingested",
    start: "2026-09-01T00:00:00Z",
    end: "2026-10-01T00:00:00Z",
    limit: 200,
));
```

`$report` is a typed `HaakCo\Custd\Admin\Usage\Report`; `->totals` carries the
per-meter totals and `->rows` the per-window detail. `->containsProvisional` and
`->containsIncomplete` are the server's own assessment, so a caller deciding
whether a number is settled reads them rather than assuming every row is final.
The window is a named `HaakCo\Custd\Admin\Usage\Query` and is validated when it
is built: an omitted `start`/`end` uses the service default (the trailing 30
days), an omitted `limit` uses `UsageClient::DEFAULT_LIMIT`, and a limit outside
`1..UsageClient::MAX_LIMIT` or an invalid RFC3339 window throws before a request
is sent.

## App usage

`$client->appHosting()->usage()` reads what a hosted app used over the last hour, 6 or 24 hours, 7 or 30 days: CPU, memory, storage and network
for the whole app and each part, with its limits, deploys and restarts. `usageLive()` reads what it uses right now. A reading that is missing is
null, never zero.

`ResourceUsage\Watch::live()` reads live usage each time a new sample is due, until `stopped` answers true or the loop
ends:

```php
$read = fn () => $client->appHosting()->usageLive($environment);
foreach (Watch::live($read, stopped: fn () => $stopping, onError: $report) as $live) {
    show($live);
}
```

With `onError` the watch goes on after a failed read; without it, the failed read throws.

## Own systems and stored metrics

A client's own hosts, nodes, workloads and containers that send OpenTelemetry metrics can be read without hosting an
app on Custd. The token needs `events.read`.

- `$client->analyticsReads()->listTelemetrySystems()` lists the systems, `listTelemetrySystemUsage()` lists up to 50 with their usage and peaks.
- `telemetrySystemUsage()` reads one system over a window, `telemetrySystemLive()` what it uses right now, in the same types as app usage.
- `listTelemetryMetrics()` and `listTelemetryMetricLabels()` find the stored metrics and their label values, `queryTelemetryMetric()` reads any of them as
  lines over time. When `omittedLines` is above zero, narrow the filters or group by fewer labels.
- `Watch::live()` also follows an own system: give it a read of `telemetrySystemLive()`.

```php
$answer = $client->analyticsReads()->queryTelemetryMetric(new MetricQuery(
    'system.cpu.time',
    aggregate: MetricAggregate::RATE,
    filters: [new MetricLabelMatch('host.name', 'web-1')],
    groupBy: ['state'],
));
```

Custd staff set how many metric series a company may store, from 100 to 1000000, with `$client->adminTenants()->updateMetricSeriesLimit()`.

## Auth-project admin helpers

`$client->adminAuthProjects()` manages Custd projects, their environments, and
the application principals a directory holds, through
`/api/v1/admin/auth-projects`:

- `createProject` / `listProjects` (pass the previous `nextAfter` as the `$after` cursor)
- `createEnvironment`
- `listPrincipalSessions`, `revokePrincipalSession`, `revokePrincipalSessions`
- `revokePrincipalMembership`

Every call takes an `AuthProject\RequestOptions`, except the two that set and
clear the image override of a sign-in domain. A machine credential must name
the platform user it acts for in `owningUserUuid`, sent as
`X-Custd-Owning-User-UUID`; Custd validates the named user as a live member of
the machine's own company. A human administrator's own token subject is the actor
and leaves it unset. The operations Custd makes retry-safe (`createProject`,
`revokePrincipalSession`, `revokePrincipalSessions`) require `idempotencyKey` and
throw before a request is sent when it is blank.

```php
$creation = $client->adminAuthProjects()->createProject(
    new \HaakCo\Custd\Admin\AuthProject\CreateRequest(
        slug: "hosting-eu",
        name: "Hosting EU",
        environmentSlug: "production",
        identityMode: \HaakCo\Custd\Admin\AuthProject\AuthProjectIdentityMode::ISOLATED,
        audienceEntitlementMode: \HaakCo\Custd\Admin\AuthProject\AuthProjectAudienceEntitlementMode::ORGANISATION_MEMBERSHIP,
    ),
    new \HaakCo\Custd\Admin\AuthProject\RequestOptions(
        owningUserUuid: $owningUserUuid,
        idempotencyKey: "create-hosting-eu",
    ),
);
```

Responses are typed `HaakCo\Custd\Admin\AuthProject` DTOs: `Creation`,
`ListResponse`, `ApplicationSessionInventory`, `SessionRevocation` and
`MembershipRevocation`.

## Analytics range query

`$client->analytics()->queryRange()` reads a tenant's own events across an
inclusive date range of at most `Client::MAX_RANGE_DAYS` days, with
`groupBy => "day"`. It returns a typed `RangeQueryResponse` whose `buckets`
carry each day's `count`/`source`/`complete` and whose `rows` are the capped
detail. The per-day completeness is the server's assessment and is surfaced
unchanged.

```php
$range = $client->analytics()->queryRange(new \HaakCo\Custd\Analytics\RangeQueryRequest(
    from: "2026-02-23",
    to: "2026-05-23",
    eventType: "page-view",
    limit: 10000,
    source: "auto",
    groupBy: "day",
));
```

The request is a named `HaakCo\Custd\Analytics\RangeQueryRequest`; `source` accepts
only omitted/empty, `auto`, or `duckdb`.

SDKs never log signed URLs, raw personal data, export bytes, or
subject identifiers outside opaque IDs.

## Durable workflows, app reviews and site copies

`$client->workflows()` runs durable workflows, `$client->reviews()` asks for a decision, and
`$client->appHosting()->createSiteCopy()` makes a temporary copy of a WordPress site. `HaakCo\Custd\Workflows\Handler` answers the signed calls
that Custd makes to your app, and needs a result store in your own database.
[How to use them](https://github.com/haakco/custd-sdk/blob/main/docs/workflows.md).

## The visitor's address (hosted apps)

Custd sends each request to a hosted app with a signed `X-Custd-Visitor-Address` header. Check it, and fall back to
`X-Forwarded-For` read past the platform's proxies. [Both ways explained](https://github.com/haakco/custd-sdk#the-visitors-address-hosted-apps). The signed header needs `ext-sodium`.

```php
use HaakCo\Custd\CustdVisitorAddress;

$address = CustdVisitorAddress::verify(
    getenv(CustdVisitorAddress::PUBLIC_KEY_ENV) ?: null,
    getenv('CUSTD_ENVIRONMENT_ID') ?: null,
    $request->header(CustdVisitorAddress::HEADER),
) ?? CustdVisitorAddress::forwarded(
    $request->header('X-Forwarded-For'),
    getenv(CustdVisitorAddress::TRUSTED_PROXY_CIDRS_ENV) ?: null,
);
```

## Local development tunneling (`custdctl apps dev`)

Webhook and durable job URLs that target `localhost` are tunneled over the open `custdctl apps dev` WebSocket, so no
public URL is needed locally. The request path comes from your declared `localhost` URL and the port comes from
`apps dev`. If multiple developers share a dev environment, the last-connected developer wins.

Alert and app notification webhooks carry `X-Custd-Signature` and `X-Custd-Timestamp` instead: check those with
`CustdSignature::verifyNotification`.

Verify the raw request body with `CustdSignature::verify` before parsing JSON:

```php
use HaakCo\Custd\CustdSignature;

$ok = CustdSignature::verify(
    $secret,
    $request->header(CustdSignature::JOB_HEADER), // or CustdSignature::WEBHOOK_HEADER
    $rawBody,
);
```
