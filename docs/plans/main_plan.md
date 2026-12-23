# Custd SDK — Plan Index

Central tracker for active implementation plans. Link every active plan here with current status.

## Active

- [Generated SDK Clients](./2026-12-23_1300_generated-clients_plan.md). Generate types, routes and plain
  calls for every language from Custd's API description. M1 (check requests), M2 (correct the
  description) and M3 (webhooks trial) are approved; M3 is done locally with our own generator,
  `tools/sdkgen`, and M4 follows.

- [SDK API Parity Automation](./2026-11-26_0006_sdk-api-parity-automation_plan.md). Every public Custd
  operation gets the same typed call in all five SDKs, or a recorded exclusion. Machine checks on both
  sides catch the next gap: a surface manifest, generated route and response-shape tests, automatic
  snapshot pull requests from Custd, and consumer fixture checks. M1-M6 are open.

- [SDK 3.66 Consumer Adoption](./2026-11-26_0300_sdk-3-66-consumer-adoption_plan.md). **Proposed, for
  another team.** Consumers on the development server are updated in the parity delivery. This team
  finds and updates the rest (TrackLab, Awthy, and an organisation-wide search).

## AI Execution Order

1. Execute the [SDK API Parity Automation](./2026-11-26_0006_sdk-api-parity-automation_plan.md) plan in
   milestone order. M1-M3 come before M6, so every new call ships with its conformance tests.
2. Every SDK change lands in Go, TypeScript, Python, PHP and Rust in the same release.

## Archived (2026-11-26)

- [Review Fixes and Status-Page Parity](../../archive/docs/plans/2026-11-26_0006_2026-11-25_2300_review-fixes-and-status-page-parity_plan.md):
  released as `v3.65.0` and `v3.65.1`. It added status-page calls to every SDK and fixed the PHP decode
  drift (empty dimensions, the preview envelope, null lists), the JS and Python preview types, the Go
  request fields, the dead Packagist job and the CI gaps.
- [Client Data Lifecycle SDK Parity](../../archive/docs/plans/2026-11-26_0006_2026-07-30_1826_client-data-lifecycle-sdk-parity_plan.md):
  the lifecycle clients ship in every 3.x release. The consumer handoff moved to the parity
  automation plan.

## Archived (2026-07-19)

- [Exact-Subject Insight SDK Parity](../../archive/docs/plans/2026-07-19_0135_2026-07-18_1948_exact-subject-insight-sdk-parity-plan.md) — released as `v1.6.5`; tag CI and release mirrors passed.

## Archived (2026-06-17)

Completed plans moved to `archive/docs/plans/`:

- [SDK Package Split & Packaging Hardening](../../archive/docs/plans/2026-06-17-2026-06-16-sdk-package-split-and-hardening_plan.md) — ✅ shipped in `v1.3.0`: root `haakco/custd-sdk` pure-PHP only; `laravel-package`/`wordpress-plugin` standalone + `export-ignore` dist; Authy→Awthy BC aliases; curl/backoff hygiene.
- [Unblock CouriB Consumer](../../archive/docs/plans/2026-06-17-2026-06-16-cb-consumer-unblock_plan.md) (umbrella) — ✅ both blockers cleared: R1 (JS→Verdaccio) and R2 (Laravel/WordPress via mirrors), current at `v1.3.2`.
- [Plan B — Subtree-Split Mirrors](../../archive/docs/plans/2026-06-17-2026-06-16-sdk-subtree-split-mirrors_plan.md) — ✅ 3 public mirrors populated + tagged `v1.3.2`; `path` shims dropped → VCS; Go module renamed to `github.com/haakco/custd-sdk-go` (split vendors `contract-fixtures/`). Only the `MIRROR_PUSH_TOKEN` infra item remains (see Deferred Work).

## Archived (2026-06-16)

- [Plan A — Version Source of Truth + Publish](../../archive/docs/plans/2026-06-16-2026-06-16-sdk-version-source-of-truth-and-publish_plan.md) — ✅ shipped: `@haakco/custd-sdk` published to Verdaccio; `VERSION` source of truth + `VersionSyncTest` + `release-guard` live.
- [SDK Static-Analysis Rollout](../../archive/docs/plans/2026-06-16-2026-06-16-sdk-static-analysis-rollout_plan.md) — ✅ implemented: PHPStan+Pint / Biome / golangci-lint / Ruff+mypy gates in CI.
- [SDK Repo Split (future)](../../archive/docs/plans/2026-06-16-2026-06-16-sdk-repo-split_plan.md) — superseded by Plan B (subtree-split mirrors).

## Deferred Work

- ✅ **Resolved by `v1.6.4`** — automated mirror publication succeeded; the
  historical placeholder `MIRROR_PUSH_TOKEN` warning is no longer current. See
  [Plan B](../../archive/docs/plans/2026-06-17-2026-06-16-sdk-subtree-split-mirrors_plan.md).
- ✅ **Done in `v1.3.2`** — dropped the `path` shims (now a VCS repo at `https://github.com/haakco/custd-sdk`); renamed the Go module to `github.com/haakco/custd-sdk-go` (the release split vendors `contract-fixtures/` so the standalone module is self-contained); added `sdk-go/VERSION` to the version-sync gate. Removed the now-duplicate root-boundary tests from the split packages (owned by `sdk-php/tests/PackageBoundaryTest.php`). Mirrors pick this up on the next successful `release-mirrors` run (needs the token below).
- **PHP analysis for `laravel-package/` + `wordpress-plugin/`** — needs larastan + WordPress stubs. See the archived [SDK Static-Analysis Rollout → Deferred Work](../../archive/docs/plans/2026-06-16-2026-06-16-sdk-static-analysis-rollout_plan.md#deferred-work).
