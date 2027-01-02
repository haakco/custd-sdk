#!/usr/bin/env bash
# Move every SDK pin and lock file in examples/app-starter to one published release. Only the SDK packages and what
# they force change. Everything resolves from the public registries, whatever mirror this machine is set up to use.
set -euo pipefail

version="${1:-}"
if [[ $# -ne 1 || ! "$version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "usage: $0 vMAJOR.MINOR.PATCH" >&2
  exit 2
fi
number="${version#v}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
starter="$root/examples/app-starter"
go_module="github.com/haakco/custd-sdk-go/v${number%%.*}"

# Empty settings, so no mirror from this machine reaches a lock file. COMPOSER_AUTH still applies.
settings="$(mktemp -d)"
trap 'rm -rf "$settings"' EXIT
export NPM_CONFIG_USERCONFIG="$settings/npmrc" NPM_CONFIG_GLOBALCONFIG="$settings/npmrc-global"
export NPM_CONFIG_REGISTRY=https://registry.npmjs.org/
export GOENV=off GOPRIVATE="" GOPROXY=https://proxy.golang.org GOWORK=off GOFLAGS=-mod=mod
export COMPOSER_HOME="$settings/composer" CARGO_HOME="$settings/cargo"

# Nothing is edited until every registry has the release.
git ls-remote --exit-code --tags https://github.com/haakco/custd-sdk.git "refs/tags/$version" >/dev/null ||
  { echo "custd-sdk has no tag $version" >&2; exit 1; }
for package in @haakco/custd-sdk @haakco/custd-react; do
  [[ "$(cd "$settings" && npm view "$package@$number" version)" == "$number" ]] ||
    { echo "npm has no $package $number" >&2; exit 1; }
done
(cd "$settings" && go list -m "$go_module@$version" >/dev/null) || { echo "Go has no $go_module $version" >&2; exit 1; }

# npm writes ^X.Y.Z to package.json and locks exactly X.Y.Z, even when a later release exists.
install=(npm install --package-lock-only --ignore-scripts --no-audit --no-fund --save-prefix=^)
(cd "$starter/web" && "${install[@]}" "@haakco/custd-sdk@$number" "@haakco/custd-react@$number")
(cd "$starter/e2e" && "${install[@]}" "@haakco/custd-sdk@$number")
(cd "$starter/servers/node" && "${install[@]}" "@haakco/custd-sdk@$number")

cd "$starter/servers/go"
go get "$go_module@$version"
go mod tidy

cd "$starter/servers/laravel"
sed -i -E "s#(\"haakco/custd-sdk\": \")\^[0-9.]+\"#\1^${number%.*}\"#" composer.json
composer update "haakco/custd-sdk:$number" --with-all-dependencies --minimal-changes --no-install --no-scripts \
  --no-interaction --no-progress

cd "$starter/servers/rust"
sed -i -E "s#^(custd-sdk = .*tag = \")v[0-9.]+\"#\1$version\"#" Cargo.toml
# Cargo also reads the .cargo/config.toml of every parent of the working directory, so run it from elsewhere.
(cd "$settings" && cargo update --manifest-path "$starter/servers/rust/Cargo.toml" -p custd-sdk)

# The SDK pin is the only Python line that moves with a release.
sed -i -E "s#(custd-sdk\.git@)v[0-9.]+(\#)#\1$version\2#" "$starter/servers/python/requirements.txt"

# Every place that names an SDK release must now name this one.
cd "$starter"
files=(
  {web,e2e,servers/node}/package{,-lock}.json servers/go/go.{mod,sum} servers/laravel/composer.lock
  servers/rust/Cargo.{toml,lock} servers/python/requirements.txt
)
reference='(custd-(sdk|react)(-|": "\^|\.git@v|\?tag=v|/tree/v|", tag = "v)|custd-sdk-go/v[0-9]+ v)[0-9]+\.[0-9]+\.[0-9]+'
for file in "${files[@]}"; do
  found="$(grep -oE "$reference" "$file" || true)"
  if [[ -z "$found" ]] || grep -qvE "[^0-9.]${number//./\\.}$" <<<"$found"; then
    printf '%s is not on %s only:\n%s\n' "$file" "$version" "${found:-no SDK reference}" >&2
    exit 1
  fi
done
grep -qF "\"haakco/custd-sdk\": \"^${number%.*}\"" servers/laravel/composer.json ||
  { echo "servers/laravel/composer.json does not require ^${number%.*}" >&2; exit 1; }
python3 "$root/scripts/check-lockfile-hosts.py" {web,e2e,servers/node}/package-lock.json servers/go/go.sum \
  servers/laravel/composer.lock servers/rust/Cargo.lock
echo "examples/app-starter is on $version"
