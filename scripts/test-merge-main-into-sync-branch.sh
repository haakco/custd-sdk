#!/usr/bin/env bash
# Proves scripts/merge-main-into-sync-branch.sh on throwaway repositories.
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/merge-main-into-sync-branch.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

commit() { # author, message
	git add --all
	git -c user.name="$1" -c user.email=test@example.com commit --quiet -m "$2"
}

# main deletes one generated file and changes another after the sync branch changed both.
start_repository() { # name, author of the sync branch's commit
	git init --quiet --initial-branch=main "$work/$1"
	cd "$work/$1"
	git config user.name test
	git config user.email test@example.com
	echo one >snapshot.json
	echo one >client.generated
	echo one >retired.generated
	commit person base
	git switch --quiet -c sync
	echo sync >snapshot.json
	echo sync >client.generated
	echo sync >retired.generated
	commit "$2" refresh
	git switch --quiet main
	echo main >snapshot.json
	echo main >client.generated
	rm retired.generated
	commit person release
	git update-ref refs/remotes/origin/main main
	git switch --quiet sync
}

fail() {
	echo "FAIL: $1" >&2
	exit 1
}

start_repository workflow-only 'github-actions[bot]'
bash "$script" snapshot.json || fail "a branch only the workflow wrote must take main"
git diff --quiet origin/main || fail "the files must be main's"
git diff --cached --quiet origin/main || fail "the index must be main's"
commit 'github-actions[bot]' merged
[[ "$(git rev-list --count sync..origin/main)" == 0 ]] || fail "main must be merged"
bash "$script" snapshot.json || fail "an up-to-date branch must pass"

start_repository person-commit person
if output="$(bash "$script" snapshot.json)"; then
	fail "a person's conflicting commit must stop the run"
fi
grep -qx client.generated <<<"$output" || fail "the conflicting file must be named"
if grep -qx snapshot.json <<<"$output"; then
	fail "a path the caller replaces must not count as a conflict"
fi

echo "merge-main-into-sync-branch: ok"
