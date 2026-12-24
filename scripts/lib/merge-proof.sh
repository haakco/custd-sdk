#!/usr/bin/env bash
# The CI run that proves a commit on main: a run on main for it, or the run of the pull request merged as it when
# that run tested the same tree.
#
# Main takes pull requests whose `CI gate` passed; they need not contain the current main. A `gh pr merge --merge`
# of a branch that does contain it adds no change, so the merge commit's tree is the head's tree and the pull
# request's run tested exactly what main holds. A branch that did not contain main merges into a combination no
# pull request run tested: only CI on main for that commit (a dispatched merge validation, or the nightly run) proves it.
#
# Sourced by `scripts/tag-version-on-merge.sh`. Needs GITHUB_REPOSITORY and an authenticated gh. GitHub lags a merge:
# the commit's pull request can take a moment to be listed and its run can still be finishing, so it waits up to
# MERGE_PROOF_WAIT_SECONDS (default 180; the pull request lookup a third of that) before answering.

## commit_proof <sha>: print the run that proves <sha>, whatever its result. A passing run on main wins, then a
## passing pull request run on the same tree, then whichever exists. Return 3 when only a run on main can prove it.
commit_proof() {
  local sha="$1" main_run pr_run status=0
  main_run="$(main_ci_run "$sha")" || return 1
  if [[ -n "$main_run" && "$(jq -r .conclusion <<<"$main_run")" == success ]]; then
    printf '%s\n' "$main_run"
    return 0
  fi
  pr_run="$(merge_ci_run "$sha")" || status=$?
  if [[ "$status" -eq 0 && "$(jq -r .conclusion <<<"$pr_run")" == success ]]; then
    printf '%s\n' "$pr_run"
    return 0
  fi
  if [[ -n "$main_run" ]]; then
    printf '%s\n' "$main_run"
    return 0
  fi
  [[ "$status" -ne 0 ]] || printf '%s\n' "$pr_run"
  return "$status"
}

## main_ci_run <sha>: print the CI run on main for <sha>, or nothing. A passing run wins, then the newest. That
## run's own last job starts the tagger, so one still finishing is waited for.
main_ci_run() {
  local sha="$1" wait="${MERGE_PROOF_WAIT_SECONDS:-180}" waited=0 runs run
  while :; do
    runs="$(gh api "repos/${GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs?head_sha=$sha&branch=main&per_page=100")" || {
      printf 'GitHub could not list the CI runs of %s.\n' "$sha" >&2
      return 1
    }
    run="$(jq -c --arg repo "$GITHUB_REPOSITORY" --arg sha "$sha" '[.workflow_runs[]?
      | select(.head_sha == $sha and .head_branch == "main" and .head_repository.full_name == $repo)
      | select(.event == "workflow_dispatch" or .event == "schedule")]
      | sort_by(.conclusion == "success", .created_at, .run_attempt) | last // empty' <<<"$runs")" || run=""
    [[ -n "$run" && "$(jq -r .status <<<"$run")" != completed && "$waited" -lt "$wait" ]] || break
    sleep 10
    waited=$((waited + 10))
  done
  printf '%s\n' "$run"
}

## merge_ci_run <sha>: print the newest CI run of the pull request merged as <sha>, whatever its result, with
## `merged_pull_request` set to its number. A pull request pushed with GITHUB_TOKEN (api-contract-sync.yml) has a
## dispatched run on its branch instead of a pull_request run; either counts. Without one, print why on stderr and
## return 1, or 3 when the pull request's tree is not the merge's.
merge_ci_run() {
  local sha="$1" api="repos/${GITHUB_REPOSITORY}" wait="${MERGE_PROOF_WAIT_SECONDS:-180}" waited=0 pulls pr number head
  local merge_tree head_tree runs run
  while :; do
    pulls="$(gh api "$api/commits/$sha/pulls")" || {
      printf 'GitHub could not say which pull request was merged as %s.\n' "$sha" >&2
      return 1
    }
    pr="$(jq -c --arg sha "$sha" '[.[]? | select(.base.ref == "main" and .merged_at != null and .merge_commit_sha == $sha)]
      | first // empty' <<<"$pulls")" || pr=""
    [[ -z "$pr" && "$waited" -lt "$((wait / 3))" ]] || break
    sleep 5
    waited=$((waited + 5))
  done
  [[ -n "$pr" ]] || {
    printf 'No pull request was merged as %s, so no pull request run proves its tree.\n' "$sha" >&2
    return 1
  }
  number="$(jq -r .number <<<"$pr")"
  head="$(jq -r .head.sha <<<"$pr")"
  [[ "$(jq -r '.head.repo.full_name // empty' <<<"$pr")" == "$GITHUB_REPOSITORY" ]] || {
    printf 'Pull request #%s comes from another repository; its runs are not this repository'"'"'s proof.\n' "$number" >&2
    return 1
  }
  merge_tree="$(gh api "$api/git/commits/$sha" --jq .tree.sha)" || merge_tree=""
  head_tree="$(gh api "$api/git/commits/$head" --jq .tree.sha)" || head_tree=""
  [[ -n "$merge_tree" && "$merge_tree" == "$head_tree" ]] || {
    printf 'Pull request #%s did not contain main when it merged as %s, so its CI run did not test what main holds.\n' \
      "$number" "$sha" >&2
    [[ -n "$merge_tree" && -n "$head_tree" ]] || return 1
    return 3
  }
  waited=0
  while :; do
    runs="$(gh api "$api/actions/workflows/ci.yml/runs?head_sha=$head&per_page=100")" || {
      printf 'GitHub could not list the CI runs of pull request #%s.\n' "$number" >&2
      return 1
    }
    run="$(jq -c --arg repo "$GITHUB_REPOSITORY" --arg head "$head" --argjson pr "$number" '
      [.workflow_runs[]? | select(.head_sha == $head and .head_repository.full_name == $repo)
        | select(.event == "pull_request" or (.event == "workflow_dispatch" and .head_branch != "main"))]
      | sort_by(.created_at, .run_attempt) | last // empty | . + {merged_pull_request: $pr}' <<<"$runs")" || run=""
    [[ -n "$run" && "$(jq -r .status <<<"$run")" != completed && "$waited" -lt "$wait" ]] || break
    sleep 10
    waited=$((waited + 10))
  done
  [[ -n "$run" ]] || {
    printf 'Pull request #%s has no CI run on its merged head %s.\n' "$number" "$head" >&2
    return 1
  }
  printf '%s\n' "$run"
}
