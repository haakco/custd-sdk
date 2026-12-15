#!/usr/bin/env bash
# Tag `v<VERSION>` once a merge that raised VERSION is proven, and start its publication
# (`.github/workflows/tag-on-merge.yml`). A merge that leaves VERSION alone releases nothing: each release is a
# version a person chose by bumping it (scripts/bump-version.sh) in a pull request.
#
# The proof is the pull request merged as the commit, when its CI run tested the same tree, or CI on main for it
# (`scripts/lib/merge-proof.sh`). The tag goes on the newest proven merge on main's first-parent line that carries
# the new VERSION. A tag pushed with GITHUB_TOKEN starts no workflow, so this dispatches release-mirrors.yml on it.
#
# Run in a checkout of main with full history and tags.
#
#   exit 0  tagged and publication started; or nothing to do (VERSION not raised, or already tagged); or waiting
#           for CI on main, which this starts for a merge no pull request run tested. Its end wakes this again.
#   exit 1  refused: no merge carrying the new VERSION has a passing run. The reason is in the run summary.
set -euo pipefail
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
REPO_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "${REPO_ROOT}"
# shellcheck source=lib/merge-proof.sh
source scripts/lib/merge-proof.sh

say() { printf '%s\n' "$*" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
refuse() {
  say "Not released: $*"
  say 'Nothing was tagged. Fix it forward through the next pull request, or tag v<VERSION> by hand (AGENTS.md).'
  exit 1
}
describe() {
  jq -r 'if .merged_pull_request then "pull request #\(.merged_pull_request)'"'"'s CI run" else "CI on main (\(.event))" end' <<<"$1"
}
run_url() { jq -r '.html_url // "its run"' <<<"$1"; }
version_at() { git show "$1:VERSION" 2>/dev/null | tr -d '[:space:]'; }

git fetch --quiet --tags origin main
head=$(git rev-parse origin/main)
version=$(version_at "${head}")
[[ "${version}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || refuse "VERSION on main is not bare semver: '${version}'."
tag="v${version}"
if git rev-parse --verify --quiet "refs/tags/${tag}" >/dev/null; then
  say "${tag} already exists; nothing to release."
  exit 0
fi
newest=$(git tag --list 'v*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -n 1 || true)
if [[ -n "${newest}" && "$(printf '%s\n%s\n' "${newest#v}" "${version}" | sort -V | tail -n 1)" != "${version}" ]]; then
  say "VERSION ${version} is not above the newest release ${newest}; nothing to release."
  exit 0
fi

# The merges since the newest release that carry the new VERSION, oldest first. A passing run of one proves its
# tree, which holds every merge below it, so the newest proven one is tagged.
commits="${head}"
[[ -z "${newest}" ]] || commits=$(git rev-list --reverse --first-parent "${newest}..${head}")
reason=$(mktemp)
trap 'rm -f "${reason}"' EXIT
target=""
target_run=""
head_run=""
head_stale=false
unproven=""
for commit in ${commits}; do
  [[ "$(version_at "${commit}")" == "${version}" ]] || continue
  status=0
  run=$(commit_proof "${commit}" 2>"${reason}") || status=$?
  if [[ "${status}" -eq 3 ]]; then
    [[ "${commit}" != "${head}" ]] || head_stale=true
    continue
  elif [[ "${status}" -ne 0 ]]; then
    unproven+=$'\n'"- ${commit:0:12}: $(cat "${reason}")"
    continue
  fi
  result="$(jq -r '"\(.status)/\(.conclusion)"' <<<"${run}")"
  [[ "${commit}" != "${head}" ]] || head_run="${run}"
  [[ "${result}" == completed/* || -n "$(jq -r '.merged_pull_request // ""' <<<"${run}")" ]] || continue
  if [[ "${result}" != completed/success ]]; then
    unproven+=$'\n'"- ${commit:0:12}: $(describe "${run}") is ${result}, not a pass ($(run_url "${run}"))."
    continue
  fi
  target="${commit}"
  target_run="${run}"
  unproven=""
done

if [[ -z "${target}" ]]; then
  if [[ -n "${head_run}" && "$(jq -r .status <<<"${head_run}")" != completed ]]; then
    say "Waiting: $(describe "${head_run}") for main's head ${head:0:12} is $(jq -r .status <<<"${head_run}") ($(run_url "${head_run}"))."
    exit 0
  fi
  if [[ "${head_stale}" == true && -z "${head_run}" ]]; then
    say "Main's head ${head:0:12} merged a combination no pull request tested: $(cat "${reason}")"
    gh workflow run ci.yml --repo "${GITHUB_REPOSITORY}" --ref main
    say "Started CI on main for it; ${tag} follows when it passes."
    exit 0
  fi
  refuse "no merge carrying VERSION ${version} since ${newest:-the first release} is proven:${unproven}"
fi

say "Releasing ${tag} at ${target:0:12}: $(describe "${target_run}") proved this exact tree ($(run_url "${target_run}"))."
git tag "${tag}" "${target}"
git push --quiet origin "refs/tags/${tag}"
gh workflow run release-mirrors.yml --repo "${GITHUB_REPOSITORY}" --ref "${tag}"
say "Tagged ${tag} and started Release Mirrors: https://github.com/${GITHUB_REPOSITORY}/actions/workflows/release-mirrors.yml"
printf 'tag=%s\nsha=%s\n' "${tag}" "${target}" >>"${GITHUB_OUTPUT:-/dev/null}"
