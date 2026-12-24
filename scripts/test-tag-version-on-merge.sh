#!/usr/bin/env bash
# Prove scripts/tag-version-on-merge.sh offline: a throwaway origin, real merge commits and trees, and GitHub answered
# from fixture files by a gh stub. Asserts what it tags, what it dispatches and what it refuses.
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "${WORK}"' EXIT
FIX="${WORK}/gh"
mkdir -p "${WORK}/bin" "${FIX}"

# GitHub's lag after a merge is played by `<file>.later` fixtures; `sleep` answers at once so the waits cost nothing.
printf '#!/bin/sh\n' >"${WORK}/bin/sleep"
cat >"${WORK}/bin/gh" <<'STUB'
#!/usr/bin/env bash
# Answers the reads of tag-version-on-merge.sh and merge-proof.sh from $FIX, each defaulting to an empty answer.
# A `fail` file makes every call fail like a signed-out gh. Dispatches are recorded, never sent.
set -euo pipefail
[[ ! -e "${FIX}/fail" ]] || { echo 'gh auth login required' >&2; exit 4; }
answer() {
  if [[ -f "${FIX}/$1" ]]; then cat "${FIX}/$1"; else echo "$2"; fi
  if [[ -f "${FIX}/$1.later" ]]; then mv "${FIX}/$1.later" "${FIX}/$1"; fi
}
endpoint="${2:-}"
case "$1 ${endpoint}" in
  "workflow run") printf '%s\n' "$*" >>"${FIX}/dispatched" ;;
  "api "*/pulls) sha="${endpoint#*commits/}"; answer "pulls-${sha%%/*}.json" '[]' ;;
  "api "*git/commits/*) git -C "$(git remote get-url origin)" rev-parse "${endpoint##*/}^{tree}" ;;
  "api "*ci.yml/runs*branch=main*) sha="${endpoint#*head_sha=}"; answer "main-${sha%%&*}.json" '{"workflow_runs":[]}' ;;
  "api "*ci.yml/runs*) sha="${endpoint#*head_sha=}"; answer "pr-${sha%%&*}.json" '{"workflow_runs":[]}' ;;
  *) echo "gh stub: unexpected call: gh $*" >&2; exit 1 ;;
esac
STUB
chmod +x "${WORK}/bin/sleep" "${WORK}/bin/gh"
export FIX PATH="${WORK}/bin:${PATH}" GITHUB_REPOSITORY=haakco/custd-sdk MERGE_PROOF_WAIT_SECONDS=30
export GITHUB_STEP_SUMMARY="${WORK}/summary" GITHUB_OUTPUT="${WORK}/output"

failures=0
check() {
  local description="$1"
  shift
  if "$@" >/dev/null; then printf '  ok    %s\n' "${description}"; else
    printf '  FAIL  %s\n' "${description}" >&2
    failures=$((failures + 1))
  fi
}
says() { grep -Fq -- "$1" <<<"${OUT}"; }
origin_tag() { git -C "${WORK}/origin.git" rev-parse --verify --quiet "refs/tags/$1^{commit}"; }
tag_count() { git -C "${WORK}/origin.git" tag | wc -l | tr -d ' '; }
dispatched() { grep -c "$1" "${FIX}/dispatched" 2>/dev/null || true; }
release() {
  git checkout --quiet main
  git pull --quiet --ff-only origin main
  OUT=$(bash scripts/tag-version-on-merge.sh 2>&1) && STATUS=0 || STATUS=$?
}

## merge <branch> [version] [from]: a pull request branch with one commit (setting VERSION when given), merged into
## main with `--merge` and pushed. Its branch starts at <from> (default: main's head). Sets MERGE and HEAD_SHA.
merge() {
  git checkout --quiet main
  git checkout --quiet -b "$1" "${3:-main}"
  echo "$1" >"$1.txt"
  [[ -z "${2:-}" ]] || echo "$2" >VERSION
  git add "$1.txt" VERSION
  git commit --quiet -m "$1"
  HEAD_SHA=$(git rev-parse HEAD)
  git checkout --quiet main
  git merge --quiet --no-ff -m "Merge $1" "$1"
  git push --quiet origin main
  MERGE=$(git rev-parse HEAD)
}

## pr_run <number> <conclusion> [event]: GitHub's answers for the pull request just merged and its CI run.
pr_run() {
  jq -n --arg merge "${MERGE}" --arg head "${HEAD_SHA}" --argjson n "$1" \
    '[{number:$n, base:{ref:"main"}, merged_at:"2026-12-16T10:00:00Z", merge_commit_sha:$merge,
      head:{sha:$head, repo:{full_name:"haakco/custd-sdk"}}}]' >"${FIX}/pulls-${MERGE}.json"
  jq -n --arg head "${HEAD_SHA}" --arg c "$2" --arg event "${3:-pull_request}" '{workflow_runs:[{id:9, head_sha:$head,
    head_branch:"topic", event:$event, head_repository:{full_name:"haakco/custd-sdk"}, status:"completed",
    conclusion:$c, created_at:"2026-12-16T09:50:00Z", run_attempt:1, html_url:"https://example.invalid/runs/9"}]}' \
    >"${FIX}/pr-${HEAD_SHA}.json"
}

## main_run <status> <conclusion>: a dispatched CI run on main for the merge just made.
main_run() {
  jq -n --arg sha "${MERGE}" --arg status "$1" --arg c "$2" '{workflow_runs:[{id:21, head_sha:$sha, head_branch:"main",
    event:"workflow_dispatch", head_repository:{full_name:"haakco/custd-sdk"}, status:$status,
    conclusion:(if $c == "" then null else $c end), created_at:"2026-12-16T11:00:00Z", run_attempt:1,
    html_url:"https://example.invalid/runs/21"}]}' >"${FIX}/main-${MERGE}.json"
}

## lagging: GitHub's first answers after the merge: no pull request listed yet, and its run still finishing.
lagging() {
  local f
  for f in "pulls-${MERGE}.json" "pr-${HEAD_SHA}.json"; do mv "${FIX}/${f}" "${FIX}/${f}.later"; done
  echo '[]' >"${FIX}/pulls-${MERGE}.json"
  jq '.workflow_runs[0] += {status: "in_progress", conclusion: null}' "${FIX}/pr-${HEAD_SHA}.json.later" \
    >"${FIX}/pr-${HEAD_SHA}.json"
}

git init --bare --quiet --initial-branch=main "${WORK}/origin.git"
git clone --quiet "${WORK}/origin.git" "${WORK}/clone" 2>/dev/null
cd "${WORK}/clone"
git config user.name "Tag Proof"
git config user.email "tag-proof@example.invalid"
mkdir -p scripts/lib
cp "${ROOT}/scripts/tag-version-on-merge.sh" scripts/
cp "${ROOT}/scripts/lib/merge-proof.sh" scripts/lib/
echo 1.0.0 >VERSION
git add VERSION scripts
git commit --quiet -m "Initial commit"
git tag v1.0.0
git push --quiet origin main v1.0.0

echo "A merge that leaves VERSION alone"
merge feature
pr_run 5 success
release
check "succeeds" test "${STATUS}" -eq 0
check "says there is nothing to release" says "nothing to release"
check "tags nothing" test "$(tag_count)" = 1

echo "A merge that raises VERSION, while GitHub is still catching up"
merge bump 1.1.0
pr_run 7 success
lagging
release
check "succeeds" test "${STATUS}" -eq 0
check "tags v<VERSION> on the merge" test "$(origin_tag v1.1.0)" = "${MERGE}"
check "names the pull request run that proved it" says "pull request #7's CI run proved this exact tree"
check "starts Release Mirrors on the tag" grep -q "workflow run release-mirrors.yml --repo haakco/custd-sdk --ref v1.1.0" "${FIX}/dispatched"

echo "The same head again"
release
check "is a no-op" test "${STATUS}" -eq 0
check "says the tag exists" says "v1.1.0 already exists"
check "dispatches nothing more" test "$(dispatched release-mirrors)" -eq 1

echo "A raised VERSION whose pull request was proved by a dispatched branch run (API contract sync)"
merge contract-sync 1.2.0
pr_run 8 success workflow_dispatch
release
check "tags it" test "$(origin_tag v1.2.0)" = "${MERGE}"

echo "A stale pull request that raised VERSION: main holds a combination no pull request tested"
merge between
pr_run 15 success
merge stale-bump 1.3.0 "$(git rev-parse HEAD~1)"
pr_run 9 success
release
check "does not fail" test "${STATUS}" -eq 0
check "starts CI on main" test "$(dispatched 'workflow run ci.yml --repo haakco/custd-sdk --ref main')" -eq 1
check "tags nothing yet" test "$(tag_count)" = 3
main_run in_progress ""
release
check "waits for the run on main" says "Waiting: CI on main (workflow_dispatch)"
check "starts it only once" test "$(dispatched 'workflow run ci.yml')" -eq 1
main_run completed success
release
check "tags once the run on main passes" test "$(origin_tag v1.3.0)" = "${MERGE}"

echo "The run on main starts the tagger from its own last job, so it can still be finishing"
merge between-again
pr_run 16 success
merge stale-again 1.3.1 "$(git rev-parse HEAD~1)"
pr_run 17 success
main_run completed success
mv "${FIX}/main-${MERGE}.json" "${FIX}/main-${MERGE}.json.later"
main_run in_progress ""
release
check "waits for it and tags" test "$(origin_tag v1.3.1)" = "${MERGE}"

echo "A merge after the bump keeps VERSION: the bump's proven merge below main's head is tagged"
merge bump-again 1.4.0
pr_run 10 success
BUMP=${MERGE}
merge follow-up
pr_run 11 failure
release
check "tags the proven merge carrying the new VERSION" test "$(origin_tag v1.4.0)" = "${BUMP}"

echo "A raised VERSION whose pull request run failed"
merge broken-bump 1.5.0
pr_run 12 failure
release
check "refuses" test "${STATUS}" -eq 1
check "names the failed run" says "#12's CI run is completed/failure"
check "tags nothing" test "$(tag_count)" = 6
merge fix
pr_run 13 success
release
check "a green merge on top carrying the same VERSION releases it" test "$(origin_tag v1.5.0)" = "${MERGE}"

echo "GitHub cannot be read"
merge unreadable 1.6.0
pr_run 14 success
touch "${FIX}/fail"
release
check "refuses" test "${STATUS}" -eq 1
check "tags nothing" test "$(tag_count)" = 7
rm -f "${FIX}/fail"

echo
[[ "${failures}" -eq 0 ]] || {
  printf 'Tag-on-merge proof failed: %d check(s).\n' "${failures}" >&2; exit 1
}
echo 'Tag-on-merge proof passed.'
