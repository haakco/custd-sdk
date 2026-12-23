#!/usr/bin/env bash
# Brings origin/main into the checked-out contract sync branch, ready for the refreshed snapshot.
# usage: merge-main-into-sync-branch.sh <generated path>...
#
# A branch only the sync workflow has written to holds nothing but generated files, so it takes
# main's files whole and the workflow regenerates on top. A line merge would stop on any generated
# file main changed or deleted. Commits a person added are merged instead, and a conflict outside
# the generated paths fails the run for them. The merge is left uncommitted for the caller.
set -euo pipefail

workflow_author="github-actions[bot]"
people="$(git log --no-merges --format='%an' origin/main..HEAD | grep -vxF "$workflow_author" || true)"

if [[ -z "$people" ]]; then
	git merge --quiet --no-commit --no-ff --strategy=ours origin/main
	git read-tree --reset -u origin/main
	exit 0
fi

if git merge --quiet --no-commit --no-ff origin/main; then
	exit 0
fi
# The caller replaces these paths, which resolves their conflicts.
git rm -r --quiet --cached --ignore-unmatch -- "$@"
conflicts="$(git diff --name-only --diff-filter=U)"
if [[ -n "$conflicts" ]]; then
	echo "::error::Merging main into the sync branch conflicts outside the generated files; merge it by hand:"
	echo "$conflicts"
	exit 1
fi
git rev-parse --quiet --verify MERGE_HEAD >/dev/null || {
	echo "::error::Merging main into the sync branch failed."
	exit 1
}
