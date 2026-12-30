# Custd SDK Agent Instructions

This repository owns the public Custd SDKs.

## Prime Directive

Improve the shared SDKs instead of creating one-off clients in product repositories. When Vorrent, TrackLab, Custd, or another project needs producer behavior, add it here, release it, then update the consumer to use the released SDK.

## Repository Map

| Path | Contents |
| --- | --- |
| `sdk-go/` | Go SDK module `github.com/haakco/custd-sdk-go/v3` (published to the `custd-sdk-go` mirror on release). |
| `sdk-js/` | TypeScript SDK package `@haakco/custd-sdk`. |
| `sdk-python/` | Python package `custd-sdk`. |
| `sdk-php/` | Composer package `haakco/custd-sdk`. |
| `sdk-rust/` | Rust crate `custd-sdk`, consumed as a git dependency at the release tag (not on crates.io). |
| `contract-fixtures/` | Shared JSON fixtures used by all SDK tests. |
| `tools/sdkgen/` | Generates SDK clients from Custd's API description ([README](tools/sdkgen/README.md)). Never edit a generated file. |
| `.github/workflows/` | CI for all SDK packages. Jobs run on the `haakco-build` self-hosted runner group. |

## Development Rules

- Search existing SDK implementations before adding new helpers.
- Keep behavior contract-compatible across all languages.
- Add or update shared fixtures when changing event envelope behavior.
- Preserve backward-compatible constructor options unless a breaking release is planned.
- A Rust integration test is a module of `sdk-rust/tests/suite.rs`, never a program of its own, and runs with `--all-features`: every program and feature set is another large copy in `target`.
- Do not commit generated dependency directories such as `node_modules/` or `vendor/`.
- Do not commit local filesystem replacements in downstream projects.

## Version Sync (one tag drives every SDK)

All SDKs release on a **single shared version**. The root `VERSION` file is the
source of truth; the git release tag is `v<VERSION>` (e.g. `v1.3.0`). Mirror repos
created by the subtree split inherit that same tag.

- **Bump every package together.** When you change `VERSION`, update the same value
  in every package that hardcodes it: `sdk-js/package.json`, `sdk-react/package.json`,
  `sdk-python/pyproject.toml`, `sdk-php/composer.json`, `sdk-go/VERSION`, and `sdk-rust/Cargo.toml`.
  `sdk-php/tests/VersionSyncTest.php` holds the enforced list — update that test in the
  same change when a published package is added or removed, and keep this list equal to it.
- **Never hardcode a version in the tag-derived Composer manifests.** The root
  `composer.json`, `laravel-package/composer.json`, and `wordpress-plugin/composer.json`
  take their version from the git tag on their split mirror — adding a `version` key
  there reintroduces drift.
- **Rebuild the checked-in JavaScript after a version bump.** Run `pnpm -C sdk-js run build` and
  review `sdk-js/dist/` before tagging. The identity guard checks the built module, declarations,
  and browser manifest against `VERSION`.
- **Tag must equal `VERSION`.** The `release-guard` CI job fails any `v*` tag push
  whose tag does not match `VERSION`.
- **The gate is enforced, not advisory.** `sdk-php/tests/VersionSyncTest.php` checks
  every manifest against `VERSION` on each run. If you add a new published package,
  add it to that test.

## Landing on main

`main` takes pull requests only (repository ruleset "main: pull requests only", since 2026-12-15): nobody pushes to it directly, admins included. A pull request merges when its `CI gate` check is green and it has no conflicts with `main`; it does not have to be up to date with `main`.

- Open a pull request only when the change is ready to merge to `main`. Every pull request runs CI on the shared runners; keep work in progress on your branch and prove it locally until it is finished.
- Bundle your work into one pull request. Each pull request costs a full CI run across every SDK language on the shared runners, so several small ones multiply that cost and queue everyone else. Put related fixes, follow-ups and version bumps from one task into the same pull request; add to your open one rather than opening another. Split only when a part must ship on its own (an urgent fix) or would hold the rest back (a risky major upgrade).
- Every change reaches `main` through a pull request, version bumps and docs included. Without switching the shared checkout's branch: commit your paths, `git push origin HEAD:refs/heads/<topic>`, then `gh pr create --base main --head <topic>`.
- The proof is the pull request's own CI run on its exact head. Do not merge `origin/main` in just to bring the branch up to date: that only costs another CI run. Merge it in only to resolve a conflict.
- Poll GitHub at most once every 3 minutes per run, or let `gh pr merge <n> --merge --auto` wait for the checks. Every agent shares one GitHub API budget.
- Merge with `gh pr merge <n> --merge` (`--auto` waits for the checks), then `git fetch origin` and `git merge --ff-only origin/main` in the checkout. Whoever merges owns a red `main` afterwards: fix it forward through the next pull request first.
- Admins can force a merge only through a pull request (`gh pr merge <n> --merge --admin`), for an emergency. Agents run under an admin account, so they never use that override unless the operator asks for that merge in so many words.
- A pull request pushed with `GITHUB_TOKEN` starts no CI run. Give it one with `gh workflow run ci.yml --ref <topic>`; `api-contract-sync.yml` already does this for its own branch.
- A release is a merge that raises `VERSION`: bump it with `scripts/bump-version.sh` in the pull request. Once that merge is proven (its pull request's CI run on the same tree, or CI on `main`, which the tagger starts), `.github/workflows/tag-on-merge.yml` tags `v<VERSION>` on it and starts `release-mirrors.yml`. A merge that leaves `VERSION` alone releases nothing. Tagging `v<VERSION>` on the merged commit by hand stays the fallback; its push starts Release Mirrors itself.
- After a release is published, `just update-app-starter-sdk v<VERSION>` moves every SDK pin and lock file in `examples/app-starter`, from the public registries only. Custd's `just update-custd-sdk v<VERSION>` then refreshes `custdctl`'s templates from that example.

## Required Checks

Run before committing:

```bash
just test
git diff --check
```

For CI changes, all GitHub Actions jobs must use `runs-on: haakco-build`.
