#!/usr/bin/env bash
# Prove scripts/select-ci-jobs.sh against real commits in a throwaway repository.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
git init --quiet --initial-branch=main
git config user.name "Selector Proof"
git config user.email "selector-proof@example.invalid"
git commit --quiet --allow-empty -m base
BASE="$(git rev-parse HEAD)"

failures=0
## expect <description> <expected selection> <file>...: commit the files on a branch from BASE and compare.
expect() {
  local description="$1" expected="$2" file got
  shift 2
  git checkout --quiet --detach "$BASE"
  for file in "$@"; do
    mkdir -p "$(dirname "$file")"
    echo "$description" >>"$file"
    git add "$file"
  done
  git commit --quiet -m "$description"
  got="$(bash "$ROOT/scripts/select-ci-jobs.sh" "$BASE" "$(git rev-parse HEAD)" 2>/dev/null |
    awk -F= '$2 == "true" {print $1}' | paste -sd' ' -)"
  if [[ "$got" == "$expected" ]]; then
    printf '  ok    %s\n' "$description"
  else
    printf '  FAIL  %s: expected "%s", got "%s"\n' "$description" "$expected" "$got" >&2
    failures=$((failures + 1))
  fi
}

ALL="go js python php rust sdkgen starter"
expect "Go source runs Go and the generated clients check" "go sdkgen" sdk-go/client.go
expect "JS and React run JS and the generated clients check" "js sdkgen starter" sdk-js/src/client.ts sdk-react/src/hooks.ts
expect "Python source runs Python and the generated clients check" "python sdkgen" sdk-python/src/custd/client.py
expect "Laravel package runs the PHP family" "php" laravel-package/src/Provider.php
expect "WordPress plugin runs the PHP family" "php" wordpress-plugin/includes/hook.php
expect "Root Composer manifest runs the PHP family" "php" composer.json
expect "React source runs JS only" "js" sdk-react/src/hooks.ts
expect "The client generator runs its own check" "sdkgen" tools/sdkgen/generate.py tools/sdkgen/README.md
expect "Rust source runs Rust and the generated clients check" "rust sdkgen" sdk-rust/src/lib.rs
expect "A version file also runs the version sync test" "js php sdkgen starter" sdk-js/package.json
expect "The Rust manifest also runs the version sync test" "php rust sdkgen" sdk-rust/Cargo.toml
expect "Docs run no SDK job" "" docs/guide.md README.md archive/old.md
expect "Contract fixtures run everything" "$ALL" contract-fixtures/api/operations.json
expect "VERSION runs everything" "$ALL" VERSION
expect "A workflow runs everything" "$ALL" .github/workflows/ci.yml
expect "A script runs everything" "$ALL" scripts/check.sh
expect "The app starter runs its own checks" "starter" examples/app-starter/servers/go/main.go
expect "The app starter docs run no job" "" examples/app-starter/README.md
expect "Other examples run everything" "$ALL" examples/node/send.ts
expect "An unnamed path runs everything" "$ALL" new-dir/file.txt
expect "Two SDKs run both" "go python sdkgen" sdk-go/a.go sdk-python/b.py

got="$(bash "$ROOT/scripts/select-ci-jobs.sh" 2>/dev/null | awk -F= '$2 == "true" {print $1}' | paste -sd' ' -)"
if [[ "$got" == "$ALL" ]]; then printf '  ok    no range runs everything\n'; else
  printf '  FAIL  no range: got "%s"\n' "$got" >&2
  failures=$((failures + 1))
fi
got="$(bash "$ROOT/scripts/select-ci-jobs.sh" "$BASE" 0000000000000000000000000000000000000000 2>/dev/null |
  awk -F= '$2 == "true" {print $1}' | paste -sd' ' -)"
if [[ "$got" == "$ALL" ]]; then printf '  ok    an unreadable range runs everything\n'; else
  printf '  FAIL  unreadable range: got "%s"\n' "$got" >&2
  failures=$((failures + 1))
fi

[[ "$failures" -eq 0 ]] || { printf 'CI selector proof failed: %d check(s).\n' "$failures" >&2; exit 1; }
echo 'CI selector proof passed.'
