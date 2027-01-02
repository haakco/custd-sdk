set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

test: infisical-test test-lockfile-hosts test-update-app-starter-sdk test-sdkgen test-go test-js test-python test-php test-rust test-release-mirrors test-tag-on-merge

check: test sdk-version-identity surface-check lint-workflows lint-markdown diff-check

# The X-Custd-Sdk identity constants must equal VERSION, or a release ships a
# client that misreports itself.
sdk-version-identity:
  bash scripts/check-sdk-version-identity.sh

# Compare each SDK's proven route coverage with the Custd operation snapshot. Pass --complete to fail
# while any required operation is missing, or --missing <sdk> to list one SDK's gaps.
surface-check *args:
  python scripts/check-sdk-surface.py {{args}}

# Refresh the operation snapshot, examples and API descriptions from what Custd publishes. Before a Custd
# deploy, pass a checkout's packages/frontend/docs-site/static/openapi directory instead.
sync-api-contract source="https://custd.com/docs/openapi":
  uv run --with pyyaml python scripts/sync-api-contract.py --source {{source}}
  just generate-clients

# The same from a Custd checkout's commit, before Custd deploys it, and rebuild the JS. It reads the commit, never
# the working tree. Rerun it whenever that branch's API changes.
sync-api-contract-commit checkout ref="HEAD":
  #!/usr/bin/env bash
  set -euo pipefail
  source=packages/frontend/docs-site/static/openapi
  dir="$(mktemp -d)"
  trap 'rm -rf "$dir"' EXIT
  git -C "{{checkout}}" archive "{{ref}}" "$source" | tar -x -C "$dir"
  just sync-api-contract "$dir/$source"
  pnpm -C sdk-js run build

# Write the generated SDK clients (tools/sdkgen/README.md). Pass --check to fail when they differ instead, or
# --sdk <go|js|python|php|rust> for one SDK.
generate-clients *args:
  bash tools/sdkgen/run.sh tools/sdkgen/generate.py {{args}}

test-sdkgen:
  bash tools/sdkgen/run.sh -m unittest discover -s tools/sdkgen
  just generate-clients --check

diff-check:
  git diff --check

lint-workflows:
  actionlint

lint-markdown:
  pnpm exec markdownlint-cli2 '**/*.md' '#**/node_modules' '#**/target' '#vendor' '#sdk-php/vendor' '#laravel-package/vendor' '#wordpress-plugin/vendor' '#.opencode' '#docs/tmp'

test-go:
  cd sdk-go && go vet ./...
  cd sdk-go && golangci-lint run ./...
  cd sdk-go && go test ./...

test-js:
  pnpm -C sdk-js install --frozen-lockfile
  pnpm -C sdk-js run lint
  pnpm -C sdk-js run typecheck
  pnpm -C sdk-js test
  pnpm -C sdk-js run build
  git diff --exit-code -- sdk-js/dist
  npm --prefix sdk-js/metro-check ci --no-audit --no-fund
  npm --prefix sdk-js/metro-check run bundle
  bash scripts/check-js-source-archive.sh
  pnpm -C sdk-react install --frozen-lockfile
  pnpm -C sdk-react run lint
  pnpm -C sdk-react run typecheck
  pnpm -C sdk-react test
  pnpm -C sdk-react run build
  git diff --exit-code -- sdk-react/dist

test-python:
  cd sdk-python && ruff check
  cd sdk-python && mypy
  cd sdk-python && python -m unittest discover -s tests

test-php:
  composer install
  cd sdk-php && composer install
  cd sdk-php && composer analyse
  cd sdk-php && composer format-check
  composer test
  # The Laravel suite runs against this checkout's SDK.
  bash scripts/install-laravel-package.sh
  cd laravel-package && composer test
  # The WordPress package resolves haakco/custd-sdk from its released tag, so its
  # suite passes only against a release that carries the classes it uses. It runs
  # here because leaving it unrunnable is how the framework packages kept a
  # `haakco/custd-sdk` range that no longer admitted any released version.
  # Its lockfile is not committed by design, hence `update` rather than install.
  cd wordpress-plugin && composer update --no-interaction --no-progress
  cd wordpress-plugin && composer test

test-rust:
  bash scripts/trim-rust-target.sh
  cd sdk-rust && cargo fmt --check
  cd sdk-rust && cargo clippy --all-targets --all-features -- -D warnings
  # The crate as a released app builds it, without the testing feature.
  cd sdk-rust && cargo clippy --lib -- -D warnings
  bash scripts/check-rust-features.sh
  cd sdk-rust && cargo test --all-features

# A machine-wide mirror setting must not reach a tracked lockfile, where nobody outside that network can use it.
test-lockfile-hosts:
  bash scripts/test-check-lockfile-hosts.sh
  python3 scripts/check-lockfile-hosts.py

# Move every SDK pin and lock file in examples/app-starter to a published release. Then run
# `just update-custd-sdk <version>` in a Custd checkout, which refreshes custdctl's templates from here.
update-app-starter-sdk version:
  bash scripts/update-app-starter-sdk.sh {{quote(version)}}

test-update-app-starter-sdk:
  bash scripts/test-update-app-starter-sdk.sh

test-release-mirrors:
  bash scripts/test-publish-release-mirror.sh

test-tag-on-merge:
  bash scripts/test-tag-version-on-merge.sh

test-contract-sync:
  bash scripts/test-merge-main-into-sync-branch.sh

# Repository-isolated developer Infisical profile (Docker required).
infisical-login:
    scripts/infisical-docker.sh login

infisical-status:
    scripts/infisical-docker.sh status

infisical-test:
    node --test scripts/test-infisical-docker.mjs
