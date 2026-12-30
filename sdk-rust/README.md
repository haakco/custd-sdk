# custd SDK (Rust)

A blocking, typed client for the Custd API. It covers the public Custd operations in the
operation snapshot (`contract-fixtures/api/operations.json`), all but `POST
/api/v1/cleanup/jobs/{uuid}/proof`, which the ingest API answers by cancelling the job:

- the Admin API: tenants, users and roles, OAuth clients and admissions, impersonation and support
  access, apps, auth projects, producers, data spaces and scopes, data labels, event types, Sites,
  measurement, time plans, workflow timings, reporting packs, jobs and scheduled tasks, storage,
  usage, audit, accounting, privacy, retention, offboarding, subject exports, campaign email,
  notifications, error issues and the tenant manifest;
- the Analytics API: reporting, event queries, measurement reads and prepared data;
- the schema registry (event schemas and parsers) and the ingest API (events, raw lines,
  monitoring, diagnostics and cleanup plans and jobs);
- RFC 8628 device-code login, which works the same way as `custdctl login --method device`.

`contract-fixtures/api/coverage/rust.json` lists the operations the route conformance test proves.

## Install

The crate is not on crates.io. Add it as a git dependency, pinned to a release tag:

```toml
[dependencies]
custd-sdk = { git = "https://github.com/haakco/custd-sdk", tag = "v3.214.0" }
```

To test your app against the in-memory `custd_sdk::testing::FakeCustd`, turn on the `testing` feature for tests only:

```toml
[dev-dependencies]
custd-sdk = { git = "https://github.com/haakco/custd-sdk", tag = "v3.214.0", features = ["testing"] }
```

The feature adds the `jiff` crate and its time zone data, which your released app does not need.

### Compile only what you use

The default is the whole client, often the largest part of an app's build. From 3.220.0 on, turn the default off and
name the areas you call; compiling then takes a fraction of the memory and time:

```toml
[dependencies]
custd-sdk = { git = "https://github.com/haakco/custd-sdk", tag = "v3.220.0", default-features = false, features = ["ingest"] }
```

| Feature | Compiles |
| --- | --- |
| none | `CustdClient`, client credentials, `DeviceLogin`, `BrowserLogin`, hosted-app discovery and webhook signatures |
| `ingest` | Sending events, errors (`SiteCollector`, `capture_mobile_error`), raw lines and endpoint timings; schemas and parsers |
| `app` | What a hosted app's server calls: `CustdClient::app()`, `AppUserGateway`, `ApplicationTokenVerifier`, `OrgDBRouter` |
| `native-sign-in` | `NativeSignIn` and the system keychain |
| `measurement` | Measurement projects, predictions, uncertainty models, time plans, reporting and event queries |
| `telemetry` | Reading traces, logs, metrics and service health |
| `error-issues` | Reading and resolving error issues, and their releases |
| `sites` | Sites, their domains, checks, monitors, reports, search and AI settings |
| `support` | Support desks and the company's own tickets |
| `app-hosting` | Deploys, databases, buckets, secrets and policies of hosted apps |
| `auth-projects` | Auth projects, directories, principals, company and protected domains |
| `campaign-email` | Campaigns, contacts, journeys and archived messages |
| `commerce` | Merchants, partners and storefronts |
| `accounting` | Accounting and its evidence |
| `admin` | Tenants, users, OAuth clients, privacy, retention, notifications and the rest of the Admin API |
| `realtime`, `testing` | Not in the default. Both include `app`. |

A missing feature is a compile error that names what is missing, never a call that fails at run time.

It uses `ureq` with rustls (ring), `serde` and `serde_json`. It has no async runtime and no
OpenSSL. Size settings such as `opt-level = "z"`, `lto`, `strip` and `panic = "abort"` belong in
the consuming binary's `[profile.release]`.

## Usage

```rust
use custd_sdk::{CustdClient, DeviceLogin, MeasurementForecastRunRequest};

let login = DeviceLogin {
    issuer_url: "https://login.custd.com".into(),
    client_id: "<public client id>".into(),
    scopes: vec!["openid".into(), "offline_access".into()],
    audience: Some("custd".into()),
};
let token = login.run(|code| {
    println!("Open {} and enter {}", code.verification_uri, code.user_code);
})?;

let client = CustdClient::new("https://api.custd.com", token.access_token);
let projects = client.list_measurement_projects(None)?;
let forecast = client.run_measurement_forecast(
    &projects.projects[0].project_uuid,
    &MeasurementForecastRunRequest::default(),
)?;
```

When the issuer returns a refresh token, keep it in secure session storage. Call
`login.refresh(&refresh_token)` with the same issuer, client ID and audience to obtain a new
access token. Serialize refreshes and save the returned refresh token before attempting another
exchange. The SDK retains the previous refresh token when the issuer omits a replacement.
`DeviceRefreshError::InvalidGrant` and `DeviceRefreshError::Unconfirmed` require a new sign-in.

`base_url` is the API edge origin, such as `https://api.custd.com` (or `https://api.dev.custd.com`
locally), which routes both the Admin and Analytics API paths.

`read_hosted_app_discovery(app_origin)` reads `/.well-known/custd.json`.

`create_app_account_entry` obtains a one-use ticket that opens hosted account settings, with a link
back to `return_path` on the app. POST the ticket as a form field to `action_url` in the same tab;
keep it out of URLs and logs (`Debug` redacts it). A refusal is `Error::Api` with its status only.

```rust
use custd_sdk::AppAccountEntryRequest;

let entry = client.create_app_account_entry(&app_access_token, &AppAccountEntryRequest {
    issuer: "https://auth.example.com".into(),
    application_origin: "https://app.example.com".into(),
    return_path: "/mine".into(),
})?;
// Render <form method="post" action={entry.action_url}> with a hidden "ticket" field.
```

A Site's public write key collects events and captures errors without a login:

```rust
use custd_sdk::{CollectorEvent, SiteCollector};

let site = SiteCollector::new("https://api.custd.com", "<site_pk_ key>", "https://www.example.com")?;
let receipt = site.collect_event(&CollectorEvent { /* … */ ..Default::default() })?;
```

`site.capture_error` sends the frames you build. Custd counts an error on a function only when its frame has the
file's path in the repository, `function` and `in_app: Some(true)`; leave `in_app` out when you cannot tell.

A system administrator acting for a client company names it with
`CustdClient::with_acting_company(slug)`. Billing calls send it as the `companySlug` query, except the
capacity offer call, which acts for no other company. The
ingest cleanup-job calls send it as `X-Custd-Effective-Company`, and the server requires an active
support grant for that company. Other calls never send it.

A machine credential names the platform user it acts for with `CustdClient::with_owning_user(uuid)`.
The hosted-app and auth-project calls send it as `X-Custd-Owning-User-UUID`; no other call does.

Event batches check that every sent event has exactly one result and that `success` agrees with
the results. Observation imports check that every row has a result and that every accepted row
has an `observationUuid`. An HTTP 202 on its own is not treated as success. A non-success answer
becomes `Error::Api`, carrying its RFC 9457 problem details.

### App usage

`CustdClient::app_hosting_usage` reads what a hosted app used over the last hour, 6 or 24 hours, 7 or 30 days: CPU, memory, storage and network
for the whole app and each part, with its limits, deploys and restarts. `app_hosting_usage_live` reads what it uses right now. A reading that is missing is
`None`, never zero.

`watch_resource_usage` reads live usage each time a new sample is due, until the loop ends or its `stopper()` is stopped
from another thread. A failed read is handed over as an error and the watch goes on after one interval:

```rust
for live in custd_sdk::watch_resource_usage(|| client.app_hosting_usage_live(&environment, None)) {
    match live {
        Ok(live) => show(live),
        Err(error) => eprintln!("{error}"),
    }
}
```

### Own systems and stored metrics

A client's own hosts, nodes, workloads and containers that send OpenTelemetry metrics can be read without hosting an
app on Custd. The token needs `events.read`.

- `list_telemetry_systems` lists the systems, `list_telemetry_system_usage` lists up to 50 with their usage and peaks.
- `get_telemetry_system_usage` reads one system over a window, `get_telemetry_system_live` what it uses right now, in the same types as app usage.
- `list_telemetry_metrics` and `list_telemetry_metric_labels` find the stored metrics and their label values, `query_telemetry_metric` reads any of them as
  lines over time. When `omitted_lines` is above zero, narrow the filters or group by fewer labels.
- `watch_resource_usage` also follows an own system: give it a read of `get_telemetry_system_live`.

```rust
let answer = client.query_telemetry_metric(&TelemetryMetricQuery {
    metric: "system.cpu.time".into(),
    aggregate: Some(TelemetryMetricAggregate::Rate),
    filters: vec![TelemetryMetricLabelMatch { label: "host.name".into(), value: "web-1".into() }],
    group_by: vec!["state".into()],
    ..Default::default()
})?;
```

Custd staff set how many metric series a company may store, from 100 to 1000000, with `update_metric_series_limit`.

### Machine access and request IDs

The `*_machine_access*` calls set what the company's machine credentials may do per feature area.
The policy only narrows a client's scopes, never widens them. `record_metadata` returns the
`X-Request-Id` of the last answer its closure received, refusals included:

```rust
use custd_sdk::{Error, MACHINE_ACCESS_BLOCKED_CODE, MachineAccessAreaSetting, MachineAccessCompanyUpdateRequest, record_metadata};

let block = MachineAccessAreaSetting { area: "privacy_erasure".into(), state: "blocked".into() };
client.update_machine_access(&MachineAccessCompanyUpdateRequest { areas: Some(vec![block]), ..Default::default() }, None)?;

let (result, metadata) = record_metadata(|| client.get_effective_machine_access("ci-deploy"));
if let Err(Error::Api(api)) = &result {
    if api.code() == Some(MACHINE_ACCESS_BLOCKED_CODE) {
        println!("{:?}", api.machine_access()); // area, blocked_by: company, machine or support_automation
    }
    println!("{:?} {:?}", api.trace_id(), metadata.request_id); // quote either in a support request
}
```

## Develop

```bash
just test-rust   # cargo fmt --check, clippy -D warnings, each feature alone, cargo test
```

The crate version is the release version. `scripts/bump-version.sh` moves it, and
`X-Custd-Sdk: rust/<version>` is derived from it at compile time.

## Local development tunneling (`custdctl apps dev`)

Webhook and durable job URLs that target `localhost` are tunneled over the open `custdctl apps dev` WebSocket, so no
public URL is needed locally. The request path comes from your declared `localhost` URL and the port comes from
`apps dev`. If multiple developers share a dev environment, the last-connected developer wins.

Alert and app notification webhooks carry `X-Custd-Signature` and `X-Custd-Timestamp` instead: check those with
`verify_custd_notification_signature`.

Verify the raw request body with `verify_custd_signature` before parsing JSON:

```rust
use custd_sdk::{CUSTD_JOB_SIGNATURE_HEADER, verify_custd_signature};

let header = headers
    .get(CUSTD_JOB_SIGNATURE_HEADER) // or CUSTD_WEBHOOK_SIGNATURE_HEADER
    .unwrap_or("");
let ok = verify_custd_signature(&secret, header, &raw_body);
```
