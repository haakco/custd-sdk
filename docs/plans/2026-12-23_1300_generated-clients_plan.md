# Generated SDK Clients Plan

**Goal:** One API change in Custd updates all five SDKs in one automatic pull request, with no request or
response type written by hand.

**Status (2026-12-23):** M1 to M3 are released. M4 is finished in the code and ships in `v3.186.0`, after
haakco/custd#434 and haakco/custd#435 are live. Left: the release, a smoke test against Custd, and moving Custd's own
consumers to it.

This replaces the "not planned" entry for generation in the
[SDK API Parity Automation plan](./2026-11-26_0006_sdk-api-parity-automation_plan.md).

## Why

- `v3.180.0` added 49 to 55 missing operations per language, by hand, five times.
- `v3.181.0` then added request fields that no caller could set.
- Two kinds of call could never succeed: creating an app server credential in every SDK, and replaying a
  webhook delivery in Python. Both left out a required request field.
- The conformance tests compare routes and responses. Nothing compares what an SDK sends.

## Verified state (2026-12-23)

- 934 operations are required in every SDK. 130 have no `operationId` in the snapshot and 219 have no
  example response.
- 309 required operations describe a JSON request body in OpenAPI.
- Known errors in the API description, which generation would copy:
  - Organisation databases and mobile error intake have no OpenAPI operation.
  - Telemetry request bodies use Go field names such as `TraceID`, and mark every field required though the
    server accepts omissions.
  - Telemetry `dependencies` and `health` read query parameters that are not listed.
  - Retention policy GET and DELETE list a body.
  - Offboarding execute requires `waiver_*` fields that the server refuses.
  - Server credential `services` is optional, but the server refuses a request without one.
  - Analytics query `source` offers `postgres`, `rollup` and `materialized`, which are valid only in answers.
  - The example for `dnssecAlgorithms` is not base64.

- **The cause behind the wrong required flags:** Custd marks a request field required whenever its Go type
  lacks `omitempty`, not when the server refuses a request without it. A first run of the M1 check on Go
  found 29 fields across 14 operations where the SDK and the description disagree, for example `roles` on
  user create, `groupBy` on range queries and `description` on time plans.

## Milestones

### M1. Check what every SDK sends (SDK repo)

- `scripts/sync-api-contract.py` records each operation's request fields and which are required.
- Each SDK's route conformance test also checks the body it already captures: every required field is
  present and no field is unknown.
- **Proof:** removing the reason from Python's `replay_delivery` fails exactly one row.
- **Status (2026-12-23): done.** It found 55 fields across 16 operations that the description had wrong, and
  calls that could never work, such as managed audit provisioning in Python and PHP.

### M2. Correct the API description (Custd)

- Make a request field required in the description only when the server refuses a request without it, and
  settle this once in the shared schema builder rather than field by field where possible.
- Fix each other error above at the Go type or route that owns it, and give every required operation an
  `operationId` and a schema.
- `just api-docs-check` fails when a public client operation has no operation ID or no schema.
- **Proof:** every SDK's request check passes with no exceptions.
- **Status (2026-12-23): done** in haakco/custd#429. `just api-docs-check` holds it.

### M3. Webhooks trial in all five languages (SDK repo)

- Compare maintained generators on the notification webhook operations. Prefer one tool for all five
  languages; accept one per language only if a single tool produces code we would not publish.
- Generated code covers types, routes and plain calls. It uses each SDK's existing transport, so sign-in,
  retries and errors behave as they do now.
- Judge it on readable code, documentation comments, optional and null handling, dependencies added,
  and how many public names change.
- Delete the handwritten webhook client in the same change. There is no period with both.
- **Proof:** the existing webhook tests and conformance rows pass, and regenerating leaves no diff.
- **Status (2026-12-23): done, released in `v3.183.0`.** The trial chose our own small generator,
  [tools/sdkgen](../../tools/sdkgen/README.md). OpenAPI Generator 7.28.0 was the nearest maintained tool. It
  needed our own templates and a preparation script as well, so it saved no code to own. The handwritten
  webhook clients are deleted. The hourly sync regenerates the clients on its pull request.
- **For M4:** the reader accepts 601 of the 747 operations in the admin-api description. The rest mostly
  need `Idempotency-Key` headers, list size limits, untyped fields, or a named enum. The templates also need
  number and required query parameters (63 of the 601) and request bodies that hold other objects.

### M4. Move the remaining areas (SDK repo)

- Move one area at a time, deleting its handwritten code. Batch the breaking names into as few releases as
  possible, before Custd goes live.
- The contract sync workflow regenerates the clients, so its pull request holds the finished change.
- These stay handwritten: sign-in, transport, retries, error capture, uploads, streams, and the React,
  Laravel and WordPress packages.
- **Status (2026-12-23): done in the code, not released.** All 934 required operations are covered in every
  language and all areas moved in one release. The breaking names are in the
  [v3.186.0 changelog](../changelog/2026-12-23-v3.186.0-generated-clients.md).

## Acceptance

- A field added to a Custd request type reaches all five SDKs in one automatic pull request.
- CI fails when generated code does not match the snapshot.
- No request or response type for a generated operation is written by hand.
