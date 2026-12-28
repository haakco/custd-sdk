#!/usr/bin/env bash
# Runs update-app-starter-sdk.sh on a copy of the example, with stand-ins for the package managers.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fail() {
  echo "test-update-app-starter-sdk: $*" >&2
  exit 1
}

current="v$(grep -oE 'custd-sdk\.git@v[0-9.]+' "$root/examples/app-starter/servers/python/requirements.txt" | cut -dv -f2)"
[[ "$current" =~ ^v3\.[0-9]+\.[0-9]+$ ]] || fail "cannot read the example's SDK version: $current"

mkdir -p "$tmp/clean/scripts" "$tmp/bin" "$tmp/clean/examples/app-starter"
cp "$root"/scripts/{update-app-starter-sdk.sh,check-lockfile-hosts.py} "$tmp/clean/scripts/"
(cd "$root/examples/app-starter" && tar -cf - {web,e2e,servers/node}/package{,-lock}.json servers/go/go.{mod,sum} \
  servers/laravel/composer.{json,lock} servers/rust/Cargo.{toml,lock} servers/python/requirements.txt) |
  tar -xf - -C "$tmp/clean/examples/app-starter"

# Each stand-in moves its own manifest and lock file, as the real tool does, and refuses a machine's own settings.
cat >"$tmp/bin/stand-in" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
tool="$(basename "$0")"
move() { sed -i "s/${OLD//./\\.}/$NEW/g" "$@"; }
[[ "$tool" != "${STALE:-}" ]] || exit 0
case "$tool $*" in
  "git ls-remote"*) [[ -z "${UNPUBLISHED:-}" ]] ;;
  "npm view"*) echo "$NEW" ;;
  "npm install"*)
    [[ "$NPM_CONFIG_REGISTRY" == https://registry.npmjs.org/ && ! -e "$NPM_CONFIG_USERCONFIG" ]]
    [[ "$*" == *"@haakco/custd-sdk@$NEW"* ]]
    move package.json package-lock.json
    ;;
  "go list"* | "go mod"*) ;;
  "go get"*) [[ "$GOPROXY" == https://proxy.golang.org && "$GOENV" == off ]] && move go.mod go.sum ;;
  "composer update"*) [[ ! -e "$COMPOSER_HOME" ]] && move composer.lock ;;
  "cargo update"*)
    [[ ! -e "$CARGO_HOME" && "$PWD" != "$CHECKOUT"* ]]
    move "$CHECKOUT/examples/app-starter/servers/rust/Cargo.lock"
    ;;
  *) echo "unexpected: $tool $*" >&2; exit 1 ;;
esac
STUB
chmod +x "$tmp/bin/stand-in"
for tool in git npm go composer cargo; do ln -s stand-in "$tmp/bin/$tool"; done

update() {
  rm -rf "$tmp/checkout"
  cp -R "$tmp/clean" "$tmp/checkout"
  env PATH="$tmp/bin:$PATH" CHECKOUT="$tmp/checkout" OLD="${current#v}" NEW="${1#v}" NPM_CONFIG_REGISTRY=https://mirror.example/ \
    GOPROXY=https://mirror.example "${@:2}" bash "$tmp/checkout/scripts/update-app-starter-sdk.sh" "$1" >"$tmp/out" 2>&1
}

update "$current" || fail "the current release failed: $(cat "$tmp/out")"
diff -r "$tmp/clean" "$tmp/checkout" || fail "the current release changed a file"

update v3.999.1 || fail "a new release failed: $(cat "$tmp/out")"
left="$(cd "$tmp/checkout/examples/app-starter" && grep -rnF "${current#v}" . || true)"
[[ -z "$left" ]] || fail "still on $current: $left"
grep -qF '"haakco/custd-sdk": "^3.999"' "$tmp/checkout/examples/app-starter/servers/laravel/composer.json" ||
  fail "composer.json was not moved"

if update v3.999.1 UNPUBLISHED=1; then fail "an unpublished release was accepted"; fi
diff -r "$tmp/clean" "$tmp/checkout" || fail "an unpublished release changed a file"

for stale in "go servers/go/go.mod" "composer servers/laravel/composer.lock" "cargo servers/rust/Cargo.lock"; do
  if update v3.999.1 STALE="${stale%% *}"; then fail "a stale ${stale#* } was accepted"; fi
  grep -qF "${stale#* } is not on v3.999.1" "$tmp/out" || fail "expected ${stale#* } to be named, got: $(cat "$tmp/out")"
done

if update 3.999.1; then fail "a version without its v was accepted"; fi
echo "update-app-starter-sdk tests passed"
