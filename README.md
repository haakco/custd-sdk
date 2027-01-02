# Custd SDK

Public SDKs for sending events to Custd.

## Packages

- `sdk-go` — Go ingestion, admin, OAuth2 producer auth, batching, retry, queueing, and dogfood helpers.
- `sdk-js` — TypeScript ingestion SDK and browser tracker.
- `sdk-react` — optional React reporting query and accessible state-display helpers for web consumers.
- `sdk-python` — Python ingestion SDK.
- `sdk-php` — PHP ingestion SDK.
- `sdk-rust` — Rust client for measurement projects, hosted-app item links and device-code login.
- `laravel-package` — Laravel provider, facade, config, and queue job wrapping the PHP SDK.
- `wordpress-plugin` — WordPress plugin package wrapping the PHP SDK for product/activity hooks.
- `contract-fixtures` — shared event fixtures used by every SDK test suite.

## Supported versions

Installation examples reviewed: 2026-11-27 against released **3.76.0**.

Only the 3.x line is supported. The 1.x tags and their releases were removed on 2026-09-23, and `v3.0.0`
replaced the reporting-pack shapes with the canonical contract: a consumer resolving an older range silently
installs code that cannot express a canonical pack.

| Package | Install |
| --- | --- |
| `haakco/custd-sdk` (PHP) | `3.76.0` |
| `haakco/custd-laravel` | `3.76.0` |
| `haakco/custd-wordpress` | `3.76.0` |
| `github.com/haakco/custd-sdk-go/v3` | `v3.76.0` |
| `@haakco/custd-sdk` (JS) | `3.76.0` on npmjs |
| `@haakco/custd-react` (JS) | `3.76.0` on npmjs |
| `custd-sdk` (Python) | `git+https://github.com/haakco/custd-sdk.git@v3.76.0#subdirectory=sdk-python` |
| `custd-sdk` (Rust) | `custd-sdk = { git = "https://github.com/haakco/custd-sdk", tag = "v3.76.0" }` |

Deleting a Go tag does not remove the version from `proxy.golang.org`, which keeps serving what it has already
cached: the earlier module paths still answer for the versions they published. Treat them as unsupported, and
add a `retract` directive on a path if it must be actively rejected.

## Rust uptime paths

Use `get_site_domain_with_uptime_path`, `list_site_domains_with_uptime_paths` or
`export_site_insights_with_uptime_path` to read the optional configured path
under `checks.http_expectations`. The existing methods keep their original
return types, and `set_site_check_path` sets the path.

## Rule

SDK functionality belongs in this repository. Product repositories must consume released SDK versions instead of creating one-off clients or committing local filesystem replacements.

Local path replacements are allowed only for uncommitted experiments while actively changing the SDK. They must not be committed to downstream projects.

## Tenant Usage Reporting

Every SDK reads the attributed usage for the authenticated tenant through
`GET /api/v1/admin/usage/me` (E7's client-visible usage reporting). The tenant
comes from the credential, so the call never names a company slug, and the
system-admin `/usage` and `/usage/export` surfaces are deliberately not exposed.

Entry points:

```go
report, err := client.Admin.Usage.Get(ctx, custd.UsageQuery{MeterSlug: "events.ingested", Limit: 200})
```

```ts
const report = await client.admin.usage.get({ meterSlug: "events.ingested", limit: 200 });
```

```python
report = client.admin.usage.get({"meterSlug": "events.ingested", "limit": 200})
```

```php
$report = $client->adminUsage()->get(new \HaakCo\Custd\Admin\Usage\Query(
    meterSlug: "events.ingested",
    limit: 200,
));
```

The report is typed in every SDK and returns per-meter totals plus per-window
rows. `containsProvisional` and `containsIncomplete` are the server's own
assessment of the rows, so a caller deciding whether a number is settled reads
them rather than assuming every row is final. An omitted window uses the service
default (the trailing 30 days); an out-of-range limit is rejected before a
request is sent. A runnable Go example lives at `sdk-go/examples/usage-report`.

## Analytics Event Range Query

Every SDK reads a tenant's own events across an inclusive date range through
`POST /api/v1/analytics/query-range` (at most 120 days, `groupBy: "day"`). The
response carries per-day `buckets` (`count`/`source`/`complete`) plus the capped
`rows`. The per-day completeness is the server's assessment and is surfaced
unchanged; the SDK never substitutes its own confidence heuristic.

- Go: `client.Analytics.QueryRange(ctx, custd.AnalyticsEventRangeQueryRequest{...})`
- TypeScript: `client.analytics.queryRange({ ... })`
- Python: `client.analytics.query_range({ ... })`
- PHP: `$client->analytics()->queryRange(new \HaakCo\Custd\Analytics\RangeQueryRequest(...))`

An over-long, reversed, or malformed range is rejected locally before a request
is sent.

## External application admission (Go)

The Go SDK exposes tenant-scoped external application review through
`client.Admin.OAuthClientAdmissions.List`, `Review`, `Approve`, and `Revoke`.
These methods use the existing authenticated admin transport and named
`AdminOAuthClientAdmission*` request/response types. A current human tenant
administrator reviews the application metadata, redirects and requested grants;
public metadata alone never grants access.

Approval must use the client ID, admission revision, security revision and grants
from the snapshot the administrator reviewed. The SDK sends that snapshot without
fetching or approving a changed request behind the caller's back. A conflict is
returned as the existing typed SDK error: review again before approving. Revocation
blocks new grants and refreshes; an access token already issued remains valid
until its expiry. The API enforces current company membership and tenant scope.

## Validation

CI runs on pull requests, on dispatch and nightly on `main` (2026-12-16). A
merge does not run CI again on `main`: the pull request's own run is the proof.
A first `changes` job (`scripts/select-ci-jobs.sh`, proved by
`scripts/test-select-ci-jobs.sh`) selects the SDK jobs a change can affect, so a
Go-only change runs no PHP, Python, JavaScript or Rust job. The `starter` job
runs one set of HTTP tests against the five `examples/app-starter` servers when
they or the JavaScript SDK change. Shared inputs
(contract fixtures, other examples, `VERSION`, workflows, scripts, toolchain) and any
path no rule names run every job; a change to a version file also runs the PHP
version sync test. A dispatch and the nightly run run every job, and the nightly
run saves the Go, Composer and Cargo caches pull requests restore. A newer
revision cancels older validation runs for the same pull request or branch; runs
on `main` are never cancelled. Version tags do not start a duplicate full test
suite. Tagged publication stays independent in `release-mirrors.yml`, so
canceling CI does not interrupt a partially published release.

**CI gate (2026-12-15).** The final `CI gate` job runs on every run
(`if: always()`), needs every other CI job, and fails when any of them failed or
was cancelled; a job the selector skipped counts as passed. It always reports under that one name, so it is the check branch
protection requires. A job added to `ci.yml` must be added to its `needs`. The
API contract sync pull request is pushed with `GITHUB_TOKEN`, which starts no
pull request run, so `api-contract-sync.yml` dispatches `ci.yml` on its branch
after each push.

**Superseded runs stop holding runners (2026-12-15).** When a pull request is
merged or closed, `cancel-closed-pr-runs.yml` cancels every queued or running CI
run on its branch. Runs on `main` and on tags are never touched.

**A merge that raises `VERSION` releases itself (2026-12-16).**
`tag-on-merge.yml` runs `scripts/tag-version-on-merge.sh` on each merge and
each CI run on `main`. When `VERSION` is above the newest `v*` tag and a merge
carrying it is proven (its pull request's CI run on the same tree, or CI on
`main`, which the tagger dispatches for a merge no pull request run tested), it
tags `v<VERSION>` there and dispatches `release-mirrors.yml` on the tag, since a
tag pushed with `GITHUB_TOKEN` starts no workflow. A merge that leaves `VERSION`
alone releases nothing. `scripts/test-tag-version-on-merge.sh` proves it
offline.

Install the pinned local toolchain:

```bash
mise install
```

```bash
mise exec -- just check
```

Run a single SDK:

```bash
mise exec -- just test-go
mise exec -- just test-js
mise exec -- just test-python
mise exec -- just test-php
```

The React helpers are a separate optional package. Install it alongside the
core TypeScript SDK at the same released version, keeping your app's supported
React and React Query versions (React 18/19 and TanStack Query 5):

```bash
pnpm add @haakco/custd-sdk@^3.76.0 @haakco/custd-react@^3.76.0
```

`@haakco/custd-react` does not create a Custd client or hold browser
credentials. The application owns authentication and supplies either its
TanStack query options or an existing `UseQueryResult`:

```tsx
import { CustdReportingState, useCustdReportingQuery } from "@haakco/custd-react";

const report = useCustdReportingQuery({
  queryKey: ["report", request],
  queryFn: () => appApi.reporting.query(request),
});

return (
  <CustdReportingState view={report.view} onRetry={() => report.refetch()}>
    {(data) => <ReportChart data={data} />}
  </CustdReportingState>
);
```

The display helper exposes loading, error, unavailable, empty, stale,
partial, stale/partial, and ready states with semantic status/alert markup.
Consumers own wording, placement, and styling through `labels`,
`renderState`, and `className`.

### Site monitoring templates

Render `SiteUptimePanel` inside your app's existing `QueryClientProvider`.
The panel loads uptime history, shows the three uptime windows and both charts,
and handles response-range selection and retries.

```tsx
import { SiteUptimePanel } from "@haakco/custd-react";
import "@haakco/custd-react/monitoring.css";

<SiteUptimePanel
  queryKey={[sessionScope, companySlug, domainUuid]}
  loadHistory={(days, signal) =>
    client.admin.siteDomains.getUptimeHistory(domainUuid, days, { companySlug, signal })
  }
  className="availability"
  labels={{ title: "Service availability", range: "Response time range" }}
/>;
```

Use a non-secret account or session scope in the query key and include the
tenant and domain. The app owns authentication and the query provider.

Import the shared stylesheet once. Set the variables on `:root` for the
whole site or on a theme container to scope them to one page. All three
templates use the same layout and typography variables.

```css
:root {
  --custd-monitoring-surface: var(--surface);
  --custd-monitoring-text: var(--text);
  --custd-monitoring-font: var(--body-font);
  --custd-monitoring-space: 1rem;
  --custd-monitoring-padding: 1rem;
  --custd-monitoring-radius: 0.75rem;
  --custd-monitoring-border: var(--border);
  --custd-uptime-up: var(--success);
  --custd-uptime-down: var(--danger);
  --custd-uptime-bar-height: 1rem;
  --custd-chart-primary: var(--accent);
}
```

For a one-off variation, use the template's `className`, `style`, and
`data-custd-part` hooks. You can also supply your own stylesheet.

The other chart variables are `--custd-uptime-degraded`, `--custd-uptime-down`,
`--custd-uptime-no-data`, and `--custd-chart-secondary`. Use `formatPercent`
and the `dailyChart` and `responseChart` props for localized values, chart
labels, timestamps, and summaries. The individual `DailyUptimeChart` and
`UptimeResponseChart` can also render history in a custom layout.

`SiteLighthousePanel` takes `history` from
`client.admin.siteDomains.getLighthouseHistory(...)` and shows the latest
desktop and mobile scores, including missing and failed runs.
`SiteStatusPageView` takes `page` from
`client.publicReads.statusPage(publicKey)` and shows component status and
published updates. Both take `className`, `style`, `labels`, and
`formatTime`. Style status rows with `[data-custd-part="status-component"]`
and `[data-state="down"]`, and Lighthouse rows with
`[data-custd-part="lighthouse-profile"]` and `[data-profile="mobile"]`.
The application controls public-page routing and data loading.

## Go Usage

```go
client := custd.NewClient(&custd.ClientConfig{
    BaseURL:      "https://ingest.example.com",
    ClientID:     "producer-client",
    ClientSecret: os.Getenv("CUSTD_CLIENT_SECRET"),
    TokenURL:     "https://auth.example.com/oauth2/token",
    Audience:     "custd",
    Scopes:       []string{"events.write"},
})
```

Go module:

```bash
go get github.com/haakco/custd-sdk-go/v3@latest
```

## Provisioned Producer Quickstart

When Custd provisions a producer, it returns a flat credential bundle. Pass it
straight to the SDK — no Hydra or OAuth wiring required.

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

Equivalent entry points per SDK:

- Go: `custd.NewClientFromProvisionedProducer(creds)`
- TypeScript: `CustdClient.fromProvisionedProducer(credentials)`
- Python: `CustdClient.from_provisioned_producer(credentials)`
- PHP: `CustdClient::fromProvisionedProducer($credentials)`

To display the bundle on a dashboard without leaking the secret, use the
matching redaction helper (`RedactedProvisionedProducer` /
`redactedProvisionedProducer` / `redacted_provisioned_producer` /
`redactedProvisionedProducer`).

A broker obtains the bundle from Custd's producer-provisioning API
(`POST /api/v1/producer-provisioning`). For provisioning, scope templates, the
lifecycle (list/inspect/rotate/revoke), and the `409` conflict recovery flow,
see the Custd guide: `docs/how-to/provision-a-producer.md`.

## Producer Setup Helper

A tenant is a company, not an application or environment. HaakCo projects belong
in the existing `haakco` tenant with project-owned data scopes/resources, Sites
and producers. Confirm the authenticated account before any provisioning:

```bash
custdctl config current
custdctl auth status --profile prod
custdctl account --profile prod
```

Use the normal producer-provisioning bundle and `fromProvisionedProducer` for
ordinary integrations. A broker's `producers.provision` authority does not let
it create companies or arbitrary OAuth clients. A human tenant administrator's
explicitly authorized login is a different principal, not a credential to borrow
silently after a broker refusal. Genuinely new external companies require the
separate platform registration/first-admin workflow; never create one per
internal project.

`TenantAdminClient.Finalize` is permanent deletion of an already soft-deleted
tenant after its readiness checks pass; it is never a step that completes
registration or provisioning. A conflict means deletion is not ready, not that
an onboarding override is needed.

The SDK-owned setup helper directly calls the tenant/OAuth admin owners. It is
for an operator already authorized for those operations, not a substitute for
producer provisioning or project-scope grants. For an internal HaakCo producer,
**use the existing company and disable tenant creation**. The helper defaults
`--ensure-tenant` to true, so pass false explicitly.

The following invocation emits one-time secret environment blocks. Execute it
only inside the approved secret-delivery flow that captures stdout privately;
do not run it into a terminal, CI log, proof log or rendered environment file.
The bearer token is supplied privately as `CUSTD_ADMIN_TOKEN`, never an argument:

```bash
go run github.com/haakco/custd-sdk-go/v3/cmd/custd-sdk-setup@v3.72.0 \
  --base-url=https://custd.com \
  --admin-url=https://custd.com \
  --token-url=https://login.custd.com/oauth2/token \
  --tenant=haakco \
  --ensure-tenant=false \
  --client-id=vorrent-media-cache \
  --scope=events.write \
  --environment=production \
  --env-prefix=VORRENT_MEDIA_CACHE_CUSTD
```

Output includes env blocks for:

- Generic SDK consumers.
- Go / TypeScript / Python / PHP SDK usage.
- Laravel package config.
- WordPress plugin config.

Required admin input:

- `CUSTD_ADMIN_TOKEN`: privately supplied bearer token with permission for the
  requested OAuth operation. Tenant creation additionally requires platform
  authority and is not part of onboarding another internal application.
- `--base-url`: Custd API base URL used by producers.
- `--token-url`: OAuth2 token endpoint producers use for `client_credentials`.
- `--tenant`: tenant/company slug.
- `--client-id`: producer OAuth client ID.
- `--ensure-tenant=false`: reuse the existing company without calling tenant creation.

HaakCo repositories obtain credentials with `just infisical-login` and the
repository-isolated Docker reader. Do not copy a host login, print the returned
bundle or commit it. Provisioning a credential, setting its project resource
grant and observing an accepted event are separate outcomes. Use one controlled
event, inspect its per-event acceptance, then verify the prepared result; HTTP
acceptance or local queue admission alone is insufficient.

## Declaring an environment

An environment (`production`, `staging`, `dev`, a preview name) records where an
event came from. **One credential serves every environment**, so sending from a
new one is not a provisioning step: set it once per process, or per event.

```ts
// JavaScript: the process default, applied to every event this client sends.
const client = new CustdClient({ baseUrl, getToken, environment: "production" });

// One event from somewhere else, e.g. a preview build.
await client.track({ ...event, environment: "preview-pr-9" });
```

```go
// Go: same shape, event declaration wins over the client default.
client := custd.NewClient(&custd.ClientConfig{BaseURL: baseURL, APIKey: token, Environment: "production"})
_ = client.Track(ctx, &custd.EventEnvelope{ ..., Environment: "preview-pr-9" })
```

```python
client = CustdClient(base_url=base_url, token=token, environment="production")
client.track({**event, "environment": "preview-pr-9"})
```

```php
$client = new CustdClient($baseUrl, $token, ["environment" => "production"]);
$client->track([...$event, "environment" => "preview-pr-9"]);
```

Details that matter:

- The declaration is sent as the reserved `custd.environment` label. Writing that
  label by hand is rejected, so there is one obvious way to declare it.
- Values are lowercase letters, digits and hyphens, at most 32 characters.
  `unclassified` is reserved for Custd and cannot be declared.
- A tenant may restrict a credential to a set of environments. A declaration
  outside that set is rejected by the API with the value named; nothing else in
  the event is affected by an unrelated restriction.
- Automatic value creation is on by default, so a new environment is recorded the
  first time an event declares it. Where a tenant has turned it off, the event is
  still accepted and reports as `unclassified` rather than being lost.
- `unclassified` in a report means the event declared nothing and its credential
  has no environment either.

## Browser Tracker

Load the tracker from the hosted stable entry:

```html
<script src="https://custd.com/custd-sdk/browser-script.js" defer></script>
```

`browser-script.js` aliases whatever artifact the deployed manifest
(`/custd-sdk/browser-manifest.json`) names, and it is served with a one-hour
bounded cache. Sites therefore pick up new SDK builds without touching their
markup, and a build that is rolled forward is never left serving a retired file.
Pinning `browser-script-<hash>.js` couples a site to one build: the file name
changes on the next release, so the markup has to be edited by hand to upgrade,
and the old URL eventually stops resolving.

## Browser Site Admin Helpers

Each SDK exposes admin Site helpers for browser tracker setup:

- create: `POST /api/v1/admin/sites`
- list: `GET /api/v1/admin/sites`
- get: `GET /api/v1/admin/sites/{siteUuid}`
- delete: `DELETE /api/v1/admin/sites/{siteUuid}`
- rotate write key: `POST /api/v1/admin/sites/{siteUuid}/rotate-write-key`

`create` returns the public browser write key once. `list` and `get` return
site metadata without the write key. `rotate write key` returns the replacement
write key once; after rotation, update browser tracker config and stop using the
old key.

## Schema Admin Helpers

Every SDK exposes the schema calls, so producer repositories need no raw `curl` scripts:

- admin-api, per tenant and event type: `POST /api/v1/admin/schema/{tenantSlug}/{eventType}/register`,
  `…/enable`, `…/dry-run`, plus `POST /api/v1/admin/schema/validate` and `GET /api/v1/admin/schema/audit`;
- the schema registry service, `/api/v1/schemas`: list event types and versions, read a version,
  register one, activate or disable it, and validate, infer or dry-run a payload.

The setup CLI can also register a directory of schema JSON files after producer
credential creation:

```bash
custd-sdk-setup --register-schemas ./infra/custd/schemas ...
```

## Time-plan Admin Helpers

The Go, TypeScript, Python, and PHP SDKs expose the same tenant-scoped,
typed time-plan admin client. It covers plan drafts and revisions, allocation
previews, publishing and retirement, run creation and history, commands, and
annotation create/list/correct/redact operations. Every call carries the
company slug; the server remains authoritative for allocations and command
results.

Use the language-specific entry point:

- Go: `client.Admin.TimePlans` with `TimePlan*` structs.
- TypeScript: `client.admin.timePlans` with exported `TimePlan*` types.
- Python: `client.admin.time_plans` with `TimePlan*` dataclasses.
- PHP: `$client->adminTimePlans()` with `HaakCo\Custd\Admin\TimePlan\*` DTOs.

For example, the typed TypeScript client validates the definition before it
crosses the HTTP boundary:

```ts
import { type TimePlanDefinition } from "@haakco/custd-sdk";

const definition: TimePlanDefinition = {
  horizonMs: 60_000,
  blocks: [{ uuid: "block-1", semanticKey: "focus", title: "Focus", basis: "absolute" }],
};

const plan = await client.admin.timePlans.create("acme", {
  planKey: "focus",
  name: "Focus",
  definition,
});
const preview = await client.admin.timePlans.preview("acme", definition);
```

These helpers were introduced in `v1.8.25`. Release `v1.8.26` updates
correction commands to target transitions by UUID through the typed
`supersedesTransitionUuid` field.

## Auth-project Admin Helpers

A consumer service that provisions and operates its own Custd identity instances
uses the project-auth control plane (`/api/v1/admin/auth-projects`) through the
same typed admin clients:

- create a project and list the projects the named owning user owns or operates
- add an environment to an existing project
- apply, preview and read back an environment's desired state
- read the environment's capability, directories and credential-store capacity
- enable, pause, resume or release one directory credential store
- read the environment's organisations and register its application clients
- invite, redeliver, revoke and list directory invitations
- read and set an application principal's profile values
- list an application principal's organisations
- list an application principal's sessions, revoke one session, revoke all sessions
- revoke an application principal's membership of one organisation
- suspend a principal's authority and revoke all mapped identities' sessions
- restore authority without changing factors; pending withdrawals are refused
- export every public identity with its own trait-completeness status
- erase the complete principal mapping set with explicit confirmation
- delete one environment, or the whole project, with the stored slug as confirmation

PHP consumers can call
`adminAuthProjects()->getEnvironmentAuthDomain($projectId, $environmentId, $options)`
to read the branded issuer, DNS proof and observed lifecycle state. Treat only an
`active` binding for the requested environment as eligible for issuer adoption.

A bind or mint is accepted when no realm slot is free: the binding is `pending`, has no `slotRef` and
waits for one. Custd admits it by itself. `admitEnvironmentAuthDomain` (Go:
`AdmitEnvironmentAuthDomain`) asks again, repeats safely and returns the stored claim. The binding
reports `slotRef`, `lifecycle`, `intentRevision` and `images` (expected, running and convergence), so a
consumer can tell a drifted realm from one that runs no container at all.

While an address is set up for the first time, the binding has `setup`: its state (`in_progress`, `ready`
or `failed`), whether it is `slow`, and four steps in order: `directory`, `service`, `address` and
`login_page`. Each step has its own state, and a `reason` when it is slow or failed. Only
`dns_record_missing` is the client's to fix, with a CNAME to `dnsTarget`. `setup` is absent for an address
set up before steps were recorded, and for one that is paused or being released. A step, state or reason
Custd adds later still decodes: as `Unknown` in Rust, and as the plain value elsewhere.

Releasing takes the address's `createdAt`, exactly as read. A repeated release then answers the removed address
and never touches a newer one; a time that fits no address answers 404. In JavaScript, do not pass it through
`Date`, which drops digits. Without it, the current address is released.
In Go, call `ReleaseEnvironmentAuthDomainAddress` to name one.

After an address is removed, people cannot sign in and the binding reads as `retired`. Bind or mint an address
within 3 days and their accounts come back; after that they are erased, and people sign up or are invited again.
`setup.users` tells which happened: `restored` or `empty`. It is absent for an environment's first
address and from 7 days after setup finished, so absent does not prove a first address.
While an address is removed, reading the environment's status answers 409 `auth_domain_retired`, so read the
sign-in domain instead.

Refusals carry stable problem codes, so a caller branches on the code rather than the detail text:
`AuthProjectDomain…Code` in Go, `AUTH_PROJECT_DOMAIN_PROBLEM_CODES` in JavaScript, `AUTH_DOMAIN_…_CODE` in
Python and Rust, and `AuthProjectClient::AUTH_DOMAIN_…_CODE` in PHP. `auth_domain_limit_reached` means the
company holds as many login addresses as it may. Do not retry it. Its counts are integers:

| SDK | In use | Allowed |
| --- | --- | --- |
| Go | `requestErr.Problem.Used` | `requestErr.Problem.Limit` |
| JavaScript, React | `error.problem?.used` | `error.problem?.limit` |
| Python | `error.used` | `error.limit` |
| PHP | `$error->problem->used` | `$error->problem->limit` |
| Rust | `api.used()` | `api.limit()` |

`auth_domain_set_up_too_often` means an address was removed and set up again too often this week. The problem's
`retryAt` says when it is possible again (Go `Problem.RetryAt`, PHP `$error->problem->retryAt`, Python
`error.retry_at`, Rust `api.retry_at()`).

Before a delete, `previewEnvironmentDeletion` and `previewProjectDeletion` report what it would remove, which linked
sites stay active, and in `refusal` why it would be refused now. They change nothing. Sites the client linked itself
survive a delete with their error reports, unless `deleteLinkedSiteUuids` names them. The receipt lists both in
`deletedLinkedSites` and `activeSites`. `deleteEnvironmentLinkedSite` deletes one linked site and keeps the environment.

Go and Python use the same names in their own case. Rust uses the operation's name: `preview_auth_project_deletion`,
`preview_auth_project_environment_deletion` and `delete_auth_project_linked_site`. Name the owning user as in the other
calls: in the request options, or in Rust with `with_owning_user`.

| Refusal | Meaning |
| --- | --- |
| `login_address_held` | An environment still has a login address. Remove it first. |
| `linked_site_changed` | A named site is not one the client linked here. Read the preview again. |
| `environment_holds_directory_store` | Cleanup of a provider client is not finished. Offboard the environment. |
| `project_holds_directory_store` | The same, for one of the project's environments. |

The names are `AuthProject…Code` in Go, `AUTH_PROJECT_DELETION_PROBLEM_CODES` in JavaScript, `…_CODE` in Python and Rust,
and `AuthProjectClient::…_CODE` in PHP.

`getLoginAddressLimit(slug)` reads a company's limit, how many addresses it holds and which environments
hold them. `updateLoginAddressLimit(slug, {limit})` changes it and needs platform authority. Both are on
the tenants client in every SDK.

The desired-state operations address one environment
(`/api/v1/admin/auth-projects/{projectId}/environments/{environmentId}`):

- apply writes the desired-state document and returns the operation receipt
- preview reports the field-level changes an apply would make and writes nothing
- status reads the environment's configured state and applied revision

The desired-state document is nested and typed end to end (identity mode,
registration policy, paused flag, audience bindings and profile fields), so a
consumer can build a valid document from the named types alone with no untyped
dictionary at the boundary. After an apply, the audience binding is read back
through status: `status.desired.audiences` is the applied binding and
`status.environmentId` is the environment binding, which is the
project/environment/audience mapping a consumer's edge admits against. The
derived provider values (`custd-app-<environmentId>-<audienceSlug>` client id and
`custd-group-<environmentId>-<audienceSlug>` group) stay derived by the consumer
per the identity contract; the SDK surfaces `status.clientSync` rather than
inventing a field the Admin API does not expose.

The machine caller's owning-user header is explicit: every call takes request
options whose `owningUserUuid` is sent as `X-Custd-Owning-User-UUID`. Custd
validates the named user as a live member of the machine caller's own company; a
human administrator's own token subject is the actor and leaves the option
unset. The operations Custd makes retry-safe (create project, apply desired
state, act on a directory, reconcile clients, issue/redeliver/revoke an
invitation, set principal profile values, revoke one session, revoke all
sessions, suspend, restore and erase) require an idempotency key and reject an
empty one before a request is sent.

A second environment does not need consumer-side sequencing: the public
`provisionRealm` helper applies the desired state (which already reconciles the
environment's application clients), enables the addressed directory credential
store at the apply revision, reconciles clients at the directory operation's new
revision, and reads status back. It refuses an unreconciled final status. Each
mutating step derives a stable key from the caller's 8–111-character base key. It returns the steps that completed and an explicit failed
step (Go `AuthProjectRealmStep`, TypeScript `AuthProjectRealmProvisionError`,
Python `AuthProjectRealmProvisionError`, PHP `RealmProvisionException`), so a
retry resumes instead of duplicating.

Directory actions are typed end to end (`enable`, `pause`, `resume`,
`release`) and the SDK rejects any other value before sending. Deleting a
project or an environment requires the stored slug as `confirmSlug`, so a
mistyped identifier cannot remove the wrong boundary. Environment offboarding
also requires the exact slug, withdraws authority and reconciles owned clients,
but retains credential-bearing data and reserved slots. Its typed receipt reports
pending provider cleanup separately; repeat offboarding to retry that cleanup.
Physical deletion refuses retained reservations or outstanding provider cleanup.

Lifecycle operations take an `ApplicationPrincipalTarget` naming the project,
environment, directory and provider subject. Custd validates that boundary;
the SDK escapes each path segment. Erasure requires `{ confirm: true }` and
returns actual deletion counts. A replay with `countsRecorded: false` does not
carry the original counts: do not interpret its zero counts as proof that
nothing was deleted.

An export contains public traits, memberships and profile values, never
credential, token, code or session material. Every entry in `identities` has
its own `traitsStatus`. Only `included` reports a complete trait set; an empty
or null set with `incomplete`, `identity_absent`, `directory_unavailable` or
`provider_unreadable` must not be presented as a complete export. Trait values
retain their JSON types, including nested objects, arrays, booleans and null.

Use the language-specific entry point:

- Go: `client.Admin.AuthProjects` with `AuthProject*` and `Application*` structs.
- TypeScript: `client.admin.authProjects` with the exported `AuthProject*` and `Application*` types.
- Python: `client.admin.auth_projects` with the `AuthProject*` and `Application*` typed dicts.
- PHP: `$client->adminAuthProjects()` with `HaakCo\Custd\Admin\AuthProject\*` DTOs.

Invitation management reads expose `acceptedPrincipalId` only from Custd's recorded acceptance
linkage. Null or absence means unavailable, including historical accepted invitations: never infer
the principal from the email address. Use the exact principal ID for directory-scoped discovery;
the application's identity key remains the verified `(issuer, subject)` pair.

The Go and PHP SDKs also expose the application's online authority decision, separately
from administration:

```go
decision, err := client.CheckApplicationAuthority(ctx, custd.ApplicationAuthorityRequest{AccessToken: applicationAccessToken})
// An error or !decision.Authorized denies admission.
```

```php
$decision = $client->checkApplicationAuthority(
    new \HaakCo\Custd\Auth\ApplicationAuthorityRequest($applicationAccessToken),
);
if (!$decision->authorized) {
    // Deny admission; HTTP 200 also carries ordinary authority-withdrawal decisions.
}
```

This sends `POST /oauth/authority-check` with the application token only. It never sends
the client's platform credential or an owning-user header. A malformed response throws;
an HTTP-success denial remains `authorized: false`. The consumer still verifies signature,
issuer, the correct carrier audience, environment/group and expiry, and owns its hard
freshness deadline. This call neither clears an edge cookie nor revokes a directory session.

```ts
const creation = await client.admin.authProjects.createProject(
  { slug: "hosting-eu", name: "Hosting EU", environmentSlug: "production", identityMode: "isolated" },
  { owningUserUuid, idempotencyKey: "create-hosting-eu" },
);

const operation = await client.admin.authProjects.applyEnvironmentDesiredState(
  creation.project.projectId,
  creation.project.environmentId,
  {
    desiredState: {
      identityMode: "isolated",
      registrationPolicy: "invite_only",
      loginPaused: false,
      audiences: [{ audience: "hosting-edge", publicClient: true, redirectUris: [], postLogoutRedirectUris: [], allowedOrigins: [] }],
      profileFields: [],
    },
    expectedRevision: 0,
  },
  { owningUserUuid, idempotencyKey: "apply-hosting-eu-production" },
);

const status = await client.admin.authProjects.getEnvironmentStatus(
  creation.project.projectId,
  creation.project.environmentId,
  { owningUserUuid },
);

const inventory = await client.admin.authProjects.listPrincipalSessions(
  creation.project.projectId,
  creation.project.environmentId,
  directoryId,
  providerSubject,
  { owningUserUuid },
);
```

Every response is a named typed DTO; no operation the Admin API does not expose is
added, and the owning-user header is never sent unless the caller names it.

## App-user gateway

Custd's organisation, team, notification, plan and import APIs accept your server's credential and refuse an app user's
token. The gateway lets your server offer them to the signed-in person. Mount it under `/api/custd`, the address the
`@haakco/custd-react` screens call.

It checks the person's token and takes the person, environment and organisation from it, never from the request. Only
the routes below exist. Custd applies its role rules to every team change, using what that person holds.

| Route under `/api/custd` | What it does |
| --- | --- |
| `GET /organisations` | The person's organisations, and `currentOrganisationId`. |
| `GET /team/members` | Members with their sign-in address, and invitations. |
| `POST /team/invitations`, `DELETE /team/invitations/{id}` | Invite, withdraw. The invite token is never sent to the browser. |
| `PUT /team/members/{id}/roles`, `DELETE /team/members/{id}` | Change roles, remove. |
| `GET /notifications/inbox`, `POST /notifications/inbox/{id}/read`, `POST /notifications/inbox/read-all` | The person's own inbox. |
| `GET` and `PUT /notifications/preferences` | The person's own preferences. |
| `GET /billing/plan`, `GET /billing/plans` | The organisation's plan and the plans on offer. Read-only: change a plan from your server. |
| `POST /csv-imports`, `GET /csv-imports/{id}`, `PUT .../mapping`, `PATCH .../rows`, `POST .../commit`, `POST .../undo` | CSV import. |

Administrators and members may import; set `roles` or `permissions` to change that. Your import callback receives the
valid rows after a commit, at most 500 at a time. A retry repeats rows, so key what you store by import ID and row number.

```go
gateway, err := custd.NewAppUserGateway(client.App, custd.AppUserGatewayConfig{})
mux.Handle(custd.AppUserGatewayPrefix+"/", http.StripPrefix(custd.AppUserGatewayPrefix, gateway))
```

In the other languages, pass the method, the path after the prefix, the query, the body and the bearer token to
`handle`, and send back the status, headers and body it returns. `examples/app-starter` mounts it in all five, and
turns imported rows into tasks.

A member's `email` is absent when Custd's sign-in directory holds none, so fall back to `subject`. Never match a person
by an address whose `emailVerified` is false: anyone can type someone else's address. Match people by `subject`.

A token belongs to one organisation. To switch, the person signs in again and chooses the organisation on Custd's
sign-in page; `CustdOrgSwitcher` starts that.

### Changing teams and API keys from your own server code

Custd refuses a server that does not say who is acting (403 `privilege_escalation_refused`). Pass the signed-in person's
subject: `actorSubject` in the request when you invite, change roles or create an API key, and as an argument when you
withdraw an invitation, remove a member or revoke a key. A key's scopes cannot exceed what that person holds.

## Checking calls from Custd

Custd signs customer webhooks (`X-Custd-Webhook-Signature`) and scheduled jobs (`X-Custd-Job-Signature`). Check the
signature against the raw body before you parse it: a parsed and re-encoded body no longer matches. A signature older
than 5 minutes is refused. A webhook's secret comes back when you create the webhook. The job secret is one per
environment: read it with `signingSecret` on the app's jobs client and replace it with `rotateSigningSecret`
(`signing_secret` and `rotate_signing_secret` in Python and Rust).

| Language | Call |
| --- | --- |
| Go | `custd.VerifySignature(custd.SignatureInput{Secret: secret, Header: header, Body: body})` |
| JavaScript | `verifyCustdSignature({ secret, header, body })` |
| Python | `verify_custd_signature(secret, header, body)` |
| PHP | `CustdSignature::verify($secret, $header, $body)` |
| Rust | `verify_custd_signature(secret, header, body)` |

### Replacing the job signing secret

`rotateSigningSecret` returns a new secret and keeps the old one signing for 24 hours, so you can change your app's
configuration without refusing a call. During that time each job call carries two headers: `X-Custd-Job-Signature`, made
with the new secret, and `X-Custd-Job-Signature-Previous`, made with the old one. An app that still holds the old secret
passes the second header to the same helper as the previous header.

Rotating again within those 24 hours is refused with a 409 and the code `signing_secret_rotation_in_progress`, because it
would cut off an app that has not changed yet. Two options override that:

- `force` makes a new secret and keeps the one it replaces for another 24 hours. The secret before that stops at once.
- `revokePrevious` makes a new secret and stops every earlier one at once. Use it when a secret has leaked.

To test this in your app, give `FakeCustd` a clock you can move:

| Language | Clock option |
| --- | --- |
| Go | `custdtest.NewFakeCustd(custdtest.Options{Now: func() time.Time { return now }})` |
| JavaScript | `new FakeCustd({ now: () => nowMs })`, in milliseconds |
| Python | `FakeCustd(now=lambda: now)`, in seconds |
| PHP | `new FakeCustd(new FakeCustdConfig(clock: fn (): float => $clock->now))`, in seconds |
| Rust | `FakeCustd::new().with_clock(move \|\| now)` |

### Checking alert and app notification webhooks

Webhooks from site alerts and app notifications use two other headers: `X-Custd-Signature` holds `v1=<hex>` and
`X-Custd-Timestamp` holds the Unix time it was made. The same raw body and 5 minute rules apply. The secret is the
`signingSecret` you got when you created the webhook, used exactly as shown.

| Language | Call |
| --- | --- |
| Go | `custd.VerifyNotificationSignature(custd.NotificationSignatureInput{Secret: secret, Header: header, Timestamp: timestamp, Body: body})` |
| JavaScript | `verifyCustdNotificationSignature({ secret, header, timestamp, body })` |
| Python | `verify_custd_notification_signature(secret, header, timestamp, body)` |
| PHP | `CustdSignature::verifyNotification($secret, $header, $timestamp, $body)` |
| Rust | `verify_custd_notification_signature(secret, header, timestamp, body)` |

### Answering durable workflows and app reviews

Every SDK has a handler for these calls: it checks the signature with both secrets, answers the test call and gives a
repeated call the answer it saved. [Durable workflows, app reviews and temporary site copies](docs/workflows.md) explains
it in each language, with the client calls.

### Local development tunneling (`custdctl apps dev`)

Webhook and durable job URLs that target `localhost` are tunneled over the open `custdctl apps dev` WebSocket, so you do
not need a public URL during local development. The request path comes from your declared `localhost` URL and the port
comes from `apps dev`. When two developers share a dev environment, the last-connected developer wins. Verify the raw
request body with the language helper above before parsing JSON.

## The visitor's address (hosted apps)

An app that Custd hosts is reached through Custd, so the connection it sees is never the visitor's. Read the address
one of two ways. Both are part of every SDK.

**Signed header (preferred).** Custd sends `X-Custd-Visitor-Address` with each request, signed with its private key for
your environment, and removes any copy the caller sent. Your app checks it with the public values
`CUSTD_VISITOR_PUBLIC_KEY` and `CUSTD_ENVIRONMENT_ID`, which Custd sets. No secret is involved, and it stays right
whatever stands between Custd and your app. A signature older than 5 minutes is refused.

**`X-Forwarded-For`.** Read it from the right and take the first address that is not in `CUSTD_TRUSTED_PROXY_CIDRS`.
Never take the leftmost entry: the caller writes it.

| Language | Signed header | `X-Forwarded-For` |
| --- | --- | --- |
| Go | `custd.VerifyVisitorAddress(custd.VisitorAddressInput{PublicKey: key, EnvironmentID: id, Header: header})` | `custd.ForwardedVisitorAddress(forwardedFor, cidrs)` |
| JavaScript | `verifyCustdVisitorAddress({ publicKey, environmentId, header })` | `custdForwardedVisitorAddress(forwardedFor, cidrs)` |
| Python | `verify_custd_visitor_address(public_key, environment_id, header)` | `forwarded_visitor_address(forwarded_for, cidrs)` |
| PHP | `CustdVisitorAddress::verify($publicKey, $environmentId, $header)` | `CustdVisitorAddress::forwarded($forwardedFor, $cidrs)` |
| Rust | `verify_custd_visitor_address(public_key, environment_id, header)` | `forwarded_visitor_address(forwarded_for, cidrs)` |

Each call answers nothing (`ok == false`, `null` or `None`) when it cannot tell, so you can try the signed header
first and fall back to `X-Forwarded-For`. Python needs the extra for the signed header: `custd-sdk[visitor]`. PHP needs
`ext-sodium`.

## Audit Admin Readers

Go, TypeScript, Python, and PHP expose the canonical admin audit readers:

- list: `GET /api/v1/admin/audit/events`
- detail: `GET /api/v1/admin/audit/events/{eventId}`
- export: `GET /api/v1/admin/audit/events/export`

Each returned `eventId` is a stable UUID. List options support explicit `tenant` or `global` scope, `companySlug`,
`affectedTenantSlug` for authorized global searches, `actorReference`, action, resource,
outcome, correlation, RFC3339 time bounds, and opaque cursor paging. Detail
lookups accept the scope and `companySlug` authorization parameters. The
returned event projection includes outcome, correlation and
operation IDs, actor display attribution and roles, safe changes/details,
coverage start, and retention disclosure. Network values are exposed only
through the server's per-field `available`, `redacted`, or `not_recorded`
states; raw metadata is not exposed by the SDK readers. Exports accept `csv`
or `json`, use the same filters without pagination parameters, and return
bounded raw bytes plus response metadata.

Use the language-specific entry point:

- Go: `client.Admin.Audit.ListEvents`, `GetEvent`, and `ExportEvents`.
- TypeScript: `client.admin.audit.listEvents`, `getEvent`, and `exportEvents`.
- Python: `client.admin.audit.list_events`, `get_event`, and `export_events`.
- PHP: `$client->adminAudit()->listEvents`, `getEvent`, and `exportEvents`.

The server remains authoritative for tenant/global authorization, historical
tenant visibility, filter validation, cursor validity, and the 1000-row export
cap. Clients must treat export bytes as opaque and must not log audit details.

## Feature Parity

| Feature | Go | TypeScript | Python | PHP | Laravel | WordPress |
| --- | --- | --- | --- | --- | --- | --- |
| Native exception capture | yes | yes | no | yes | via PHP SDK | via PHP SDK |
| Event ingest | yes | yes | yes | yes | PHP wrapper | PHP wrapper |
| Batch queue/flush | yes | yes | yes | yes | PHP wrapper | server hook events |
| Durable file-backed queue (intentional asymmetry in v1.8.9) | no, in-memory | no, in-memory | yes (`FileQueueStorage` + selective ack) | yes (own `FileQueueStore`) | via PHP SDK | via PHP SDK defaults |
| OAuth producer auth | yes | yes | yes | yes | config wrapper | settings wrapper |
| Provisioned producer bundle | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Retry + gzip batch compression | yes | yes | yes | yes | via PHP SDK | via PHP SDK defaults |
| RFC 9457 problem parsing | yes | yes | message rendering | yes | via PHP SDK | via PHP SDK |
| Admin tenants/OAuth/sites/schemas | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site domain ownership, audit findings, uptime checks, incidents and search performance | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site client report, uptime/Lighthouse history and report shares | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site page tools: finding remedies, page facts, page rechecks, draft checks, robots tester | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site search rows, URL Inspection and project context (brands, competitors, markets) | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site IndexNow key, verification and URL submissions | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site audit pages and delta, Lighthouse extra pages and per-page history | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site saved reports with templates, and shares of a saved report | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site web data: web domains and pages, topic trends, content gap, keyword lists and clusters | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site access-log traffic, AI visibility and access-log hour replay (system admin) | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site keyword rank tracking from Search Console | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site search value: a fixed finding's search impact and the goals each search page lands | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site referring domains by source (Bing, Common Crawl, crawl) with authority and lost links | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Opt-in shared search pool: setting, terms-version join, pooled query bands and per-keyword rankings bands | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site draft tools (slug, redirect, phrase use), wording compare and saved UTM campaign links | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site next actions, the portfolio summary and the report's next actions (`site-insights-read` template) | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site content-scope draft checks, page search queries with title options, Bing keyword demand and related keywords | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Site GA4 analytics, Site Insights export, search import retry and Site Insights task status (system admin) | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Durable workflows and app reviews: client calls and signed call handler | yes | yes | yes | yes | route controller | via PHP SDK |
| Temporary copies of a hosted WordPress site | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Tenant usage report | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Analytics event range query | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Typed time-plan admin clients | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Auth-project admin clients (projects/environments/principals/desired state) | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Apps admin: idempotent create, list, read and CI deploy credentials | yes | yes | no | no | no | no |
| Tenant notification webhooks, including Slack destinations | yes | no | no | no | no | no |
| Application authority decision (POST/JSON, parsed HTTP-200 denial) | yes | no | no | yes | via PHP SDK | via PHP SDK |
| Invitation acceptance → exact principal linkage | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Dogfood event helper | yes | yes | yes | yes | via PHP SDK | via PHP SDK |
| Browser tracker | no, not a browser runtime | yes | no, not a browser runtime | no, not a browser runtime | no, use JS tracker | install/use JS tracker |
| Awthy audit/redaction DTOs | no, not generic | no, not generic | no, not generic | yes | via PHP SDK | out of scope |

## WordPress Plugin Usage

Install `haakco/custd-wordpress` from its public mirror via Composer VCS (no
Packagist; the GitHub repos are public, so no auth token is needed):

```json
{
  "repositories": [
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk-wordpress" },
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk" }
  ],
  "require": {
    "haakco/custd-wordpress": "^3.0"
  }
}
```

For Composer installs, symlink `vendor/haakco/custd-wordpress/` into
`wp-content/plugins/custd/` before activating the plugin so it can still reach
the project `vendor/autoload.php`. Raw GitHub source ZIPs are not standalone
plugin artifacts; ZIP installs need a built release artifact with Composer
dependencies included. See `wordpress-plugin/README.md` for details.

Provision credentials for the existing company. If the authorized setup-helper
path is appropriate, capture its generated `CUSTD_WP_*` block through the private
secret-delivery flow described above:

```bash
go run github.com/haakco/custd-sdk-go/v3/cmd/custd-sdk-setup@v3.72.0 \
  --base-url=https://custd.com \
  --admin-url=https://custd.com \
  --token-url=https://login.custd.com/oauth2/token \
  --tenant=existing-company \
  --ensure-tenant=false \
  --client-id=my-wordpress-site \
  --scope=events.write \
  --environment=production
```

The plugin records redacted WordPress login, registration, post-status, and
heartbeat events through the shared PHP SDK. Authy/WPAuth managed audit export
uses the SDK Awthy DTOs and Authy's export subsystem instead of this generic
plugin path.

## Laravel Usage

Install `haakco/custd-laravel` from its public mirror via Composer VCS (no
Packagist; public repos, no auth token needed). Add the mirror and the SDK repo
so the transitive `haakco/custd-sdk` resolves:

```json
{
  "repositories": [
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk-laravel" },
    { "type": "vcs", "url": "https://github.com/haakco/custd-sdk" }
  ],
  "require": {
    "haakco/custd-laravel": "^3.0"
  }
}
```

```bash
composer require haakco/custd-laravel:^3.0
```

See `laravel-package/README.md` for the full config + usage reference.

Publish the Laravel config:

```bash
php artisan vendor:publish --tag=custd-config
```

For an authorized setup-helper operation, reuse the existing company and
capture its output through the private secret-delivery flow described above:

```bash
go run github.com/haakco/custd-sdk-go/v3/cmd/custd-sdk-setup@v3.72.0 \
  --base-url=https://custd.com \
  --admin-url=https://custd.com \
  --token-url=https://login.custd.com/oauth2/token \
  --tenant=existing-company \
  --ensure-tenant=false \
  --client-id=my-app-producer \
  --scope=events.write \
  --environment=production \
  --env-prefix=MY_APP
```

Configure Laravel with the generated env block:

```dotenv
CUSTD_BASE_URL=https://custd.com
CUSTD_CLIENT_ID=my-app-producer
CUSTD_CLIENT_SECRET=...
CUSTD_TOKEN_URL=https://login.custd.com/oauth2/token
CUSTD_AUDIENCE=custd
CUSTD_SCOPES=events.write
CUSTD_BATCH_MAX_SIZE=100
CUSTD_QUEUE_ENABLED=false
CUSTD_QUEUE_MAX_SIZE=1000
```

Use the facade for immediate sends or dispatch the queue-safe job when the event
should run through Laravel queues. The job resolves `CustdClient` in `handle()`,
so queued payloads contain event data only, not OAuth secrets or SDK clients.

```php
use HaakCo\LaravelCustd\Facades\Custd;
use HaakCo\LaravelCustd\Jobs\SendCustdEvent;

Custd::track($event);
SendCustdEvent::dispatch($event)->onQueue("analytics");
```

For Laravel async delivery, prefer Laravel queues through `SendCustdEvent`.
`CUSTD_QUEUE_ENABLED=true` uses the PHP SDK queue inside the Laravel worker
process; configure `CUSTD_QUEUE_STORE` and `CUSTD_QUEUE_PATH` if you need a
durable store. Do not rely on the default in-memory store for FPM or Octane
request-end durability.

## Developer secrets and mise

On macOS, Linux and Windows x64, run `mise trust` and `mise install`.
On Windows, run the test recipes from Git Bash (included with Git for Windows)
with native mise on PATH. Rust tests also need the MSVC C++ Build Tools and a
Windows SDK. Go paths use `USERPROFILE` on Windows and `HOME` on macOS and Linux.

The pinned HaakCo PHP plugin builds PHP on macOS and Linux and downloads the
official PHP binary on Windows. Use plain `mise install` on Windows because the
PHP plugin downloads the binary during its post-install hook. If mise warns that
the installed PHP plugin source differs from `[plugins]`, run
`mise plugins install --force php`, then `mise install` again.

Verified 2026-09-18: mise loads static `.env` configuration only; it never
runs an Infisical startup loader or reads a cached Infisical export.
With Docker running, use `just infisical-login`, `just infisical-status`, and
`just infisical-test` for this repository's isolated profile. Secret reads
must select project, environment, and path explicitly through the wrapper.
CI machine identities remain separate from these developer login volumes.

For already-installed tools during GitHub rate limiting, use
`MISE_OFFLINE=1 mise exec -- <command>`. Missing tools still require upstream
access; this option blocks mise HTTP requests, not the child command's network.

## Native error capture (Go, JavaScript and PHP)

These SDKs capture directly to Custd without a Sentry package. Use a registered Site's write key: a browser Site
allowlists the application's exact origins; a server-only Site has no allowed origins. Never expose a server key
in browser configuration. Error capture is optional and does not replace local operational logs.

```ts
import { ErrorCaptureClient, installBrowserErrorCapture } from "@haakco/custd-sdk";

const errors = new ErrorCaptureClient({ baseUrl, writeKey, environment: "production", release: "app@1.0.0" });
const close = installBrowserErrorCapture(errors);
await errors.captureException({ error, mode: "handled" });
// Call close() when this application unmounts.
```

```php
$errors = new \HaakCo\Custd\ErrorTracking\Client(
    new \HaakCo\Custd\ErrorTracking\Config($baseUrl, $writeKey, 'production', 'app@1.0.0'),
);
$result = $errors->captureException(new \HaakCo\Custd\ErrorTracking\CaptureRequest($error));
```

By default, only exception types, bounded code filenames/line numbers, release/environment, the configured commit and an
optional application ULID are sent. Messages, absolute paths, query strings, request/response bodies, users, cookies, arguments and source content
are excluded before transport. Capture never throws: the result distinguishes accepted, rejected, unavailable and
limited. Each client captures at most 20 errors; JavaScript allows at most four concurrent sends. Payloads are capped
at 16 KiB and a send times out after two seconds. Own one client per server request or browser page, not a global server
singleton. Browser listeners have an explicit detach function and never cancel browser events.

When Custd gives no answer, 429 or 5xx, the SDK sends the same report again: at most three times, about 2, 10 and 30
seconds after each failure, or later when Custd asks for that with `Retry-After`. At most ten reports wait, in memory
only, and your code never waits for them. The event ID stays the same, so Custd does not store a report twice. A result
with `willResend` means that the SDK does this itself: do not send that report again.

| Runtime | Who sends it again |
| --- | --- |
| Browser, Python | The SDK. A page or process that closes gives the waiting reports one last try. |
| Node, React Native | The SDK, only while the process runs. |
| Go | `ErrorReporter`. `Close` gives the waiting reports one last try. `ErrorCaptureClient` tries once. |
| Rust | A background thread, only while the process runs. |
| Cloudflare Workers | The SDK, when you pass `waitUntil`: `captureException(request, { waitUntil: ctx.waitUntil.bind(ctx) })`. |
| PHP | Your queue. `$result->resend` holds what to send, and after how many seconds. |
| Laravel | The default queue, when `CUSTD_ERROR_RESEND=true`. |

To link an error to its source, also configure these. All three are optional, and a malformed commit or repository
path is ignored:

| Go | JavaScript | PHP | Value |
| --- | --- | --- | --- |
| `Commit` | `commit` | `commit` | The commit the application was built from, 7 to 40 hex characters. |
| `RepoRoot` | `repoRoot` | `repoRoot` | The local folder of the code. Files inside it are sent with their path from there; others keep their base name. |
| `RepoPath` | `repoPath` | `repoPath` | That folder's place in the repository, such as `services/api`, when it is not the repository's own root. |

They apply to errors raised in the same process. A relayed event never gets the relay's commit or paths, and a browser
URL always keeps only its base name.

The native client uses Custd's existing envelope intake contract; this preserves backend grouping, issue state and
alerts without shipping any third-party collector. Go exposes `NewErrorCaptureClient` for request-scoped capture
and `NewErrorReporter` for bounded, nonblocking process reporting. The reporter validates JavaScript relay events
and offers confirmed delivery for authenticated application relays. JavaScript exports `createErrorCaptureEvent`
and `installNativeErrorCapture` for Expo/React Native integration without exposing server write keys.

An authenticated application relay forwards the event its browser or mobile app formatted, using the relay's own
server Site key: Go `CaptureEvent`, Python `capture_event`, Rust `capture_error`, JavaScript
`ErrorCaptureClient.captureEvent(event)` and PHP `Client::captureEvent(CaptureEvent::fromArray($body))`. Each one
refuses an unknown field or an unsafe value, reports the relay's own environment and returns the collector's result.

```php
$result = $errors->captureEvent(\HaakCo\Custd\ErrorTracking\CaptureEvent::fromArray($request->json()->all()));
```

To see why an error happened, opt in to scrubbed messages in both places: pass `includeErrorMessage: true` to
`createErrorCaptureEvent` in the app, and turn on the relay client's include-message option (`includeErrorMessage`,
Go `IncludeErrorMessage`, Python `include_error_message`, Rust `with_include_error_message`). Upgrade the relay first:
an older JavaScript or PHP relay refuses an event with a `message`. The relay scrubs the message again, and drops it
when its own option is off. Scrubbing removes emails, known key formats, `Authorization` and other named secrets, URL
query strings, decimal coordinate pairs, phone numbers written with spaces or dashes and runs of eight or more digits,
and keeps at most 1024 characters (1024 bytes in PHP). **It cannot recognize names or street addresses**, so do not
put them in error messages.

A Laravel application sets `CUSTD_ERROR_WRITE_KEY` and adds one line to `bootstrap/app.php`; see the
[Laravel package](laravel-package/README.md#error-tracking).

For authenticated analytics relays, Go `SendEvents` returns confirmed `AcceptedEventIDs`, including partial
acceptance, without queueing or retrying. JavaScript `createEventId` provides opaque per-event UUIDs in native
runtimes without Web Crypto. Keep those IDs stable for acknowledgement; they are not authentication tokens.
Browser error listeners accept a structural capture callback, so an authenticated application relay uses the
same listener lifecycle as direct Site capture.
