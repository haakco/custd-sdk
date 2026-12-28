#!/usr/bin/env bash
# Select the CI jobs a change needs, so a job it cannot affect never asks for a runner.
#
# Usage: select-ci-jobs.sh [<base-sha> <head-sha>]
#
# Prints `<job>=true|false` for go, js, python, php, rust, sdkgen (the generated clients check) and
# starter (the five app-starter servers), and appends the same lines to
# $GITHUB_OUTPUT when it is set. The `workflows` job (lint, docs, identity and surface checks) is cheap
# and always runs, so it is not listed. Without a range (a dispatch, the nightly run) or when the
# diff cannot be read, every job runs. A path no rule names runs every job: an unknown input is
# never assumed harmless.
set -euo pipefail

JOBS=(go js python php rust sdkgen starter)
declare -A selected=()
for job in "${JOBS[@]}"; do selected[$job]=false; done
select_all() { for job in "${JOBS[@]}"; do selected[$job]=true; done; }

# The files that carry the shared version. sdk-php/tests/VersionSyncTest.php (the php job) holds them to
# VERSION, so changing any of them runs it.
is_version_file() {
  case "$1" in
    sdk-go/VERSION | sdk-go/version.go | sdk-js/package.json | sdk-js/src/version.ts | sdk-react/package.json | \
      sdk-python/pyproject.toml | sdk-python/src/custd/version.py | sdk-php/composer.json | \
      sdk-php/src/CustdClient.php | wordpress-plugin/custd.php | sdk-rust/Cargo.toml) return 0 ;;
  esac
  return 1
}

classify() {
  local file="$1"
  is_version_file "$file" && selected[php]=true
  # Every SDK holds generated clients, so a hand edit to one must meet the check.
  [[ "$file" == sdk-* && "$file" != sdk-react/* ]] && selected[sdkgen]=true
  # The servers run against FakeCustd from this tree. They install released SDKs, so no other SDK can affect them.
  [[ "$file" == sdk-js/* ]] && selected[starter]=true
  case "$file" in
    examples/app-starter/*.md) ;;
    examples/app-starter/*) selected[starter]=true ;;
    sdk-go/*) selected[go]=true ;;
    sdk-js/* | sdk-react/*) selected[js]=true ;;
    sdk-python/*) selected[python]=true ;;
    sdk-php/* | laravel-package/* | wordpress-plugin/* | composer.json | composer.lock | phpunit.xml) selected[php]=true ;;
    sdk-rust/*) selected[rust]=true ;;
    # What the generator writes is under sdk-*/, which selects those SDKs.
    tools/sdkgen/*) selected[sdkgen]=true ;;
    # Read by the workflows job alone, which always runs.
    docs/* | archive/* | *.md | LICENSE | .gitignore | .github/actionlint.yaml) ;;
    # Shared inputs (contract fixtures, examples, VERSION, workflows, scripts, toolchain) and anything unnamed.
    *) select_all ;;
  esac
}

base="${1:-}"
head="${2:-}"
if [[ "$base" =~ ^[0-9a-f]{40}$ && "$head" =~ ^[0-9a-f]{40}$ ]] &&
  changed="$(git diff --name-only "$base...$head" 2>/dev/null)"; then
  while IFS= read -r file; do
    [[ -z "$file" ]] || classify "$file"
  done <<<"$changed"
else
  echo "No readable change range; every job runs." >&2
  select_all
fi

for job in "${JOBS[@]}"; do
  printf '%s=%s\n' "$job" "${selected[$job]}"
  [[ -z "${GITHUB_OUTPUT:-}" ]] || printf '%s=%s\n' "$job" "${selected[$job]}" >>"$GITHUB_OUTPUT"
done
