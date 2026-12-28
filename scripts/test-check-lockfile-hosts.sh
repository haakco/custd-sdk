#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

# Each lockfile passes with its public host and fails with the same line on a private one.
check() {
  local name="$1" public="$2" private="$3"
  printf '%s\n' "$public" > "$tmpdir/$name"
  python3 "$repo_root/scripts/check-lockfile-hosts.py" "$tmpdir/$name"
  printf '%s\n%s\n' "$public" "$private" > "$tmpdir/$name"
  if [[ "$name" == composer.lock ]]; then printf '%s\n' "$private" > "$tmpdir/$name"; fi
  if python3 "$repo_root/scripts/check-lockfile-hosts.py" "$tmpdir/$name" 2> "$tmpdir/stderr"; then
    echo "$name with a private host was accepted" >&2
    exit 1
  fi
  grep -q 'mirror.example' "$tmpdir/stderr"
}

check uv.lock \
  'source = { registry = "https://pypi.org/simple" }' \
  'sdist = { url = "https://mirror.example/pypi/a.tar.gz", hash = "sha256:00" }'
check pnpm-lock.yaml \
  'resolution: {integrity: sha512-00, tarball: https://registry.npmjs.org/a/-/a-1.0.0.tgz}' \
  'resolution: {integrity: sha512-00, tarball: https://mirror.example/a/-/a-1.0.0.tgz}'
check package-lock.json \
  '"resolved": "https://registry.npmjs.org/a/-/a-1.0.0.tgz", "funding": "https://sponsor.example"' \
  '"resolved": "https://mirror.example/a/-/a-1.0.0.tgz"'
check yarn.lock \
  '  resolved "https://registry.npmjs.org/a/-/a-1.0.0.tgz#00"' \
  '  resolved "https://mirror.example/a/-/a-1.0.0.tgz#00"'
check Cargo.lock \
  'source = "registry+https://github.com/rust-lang/crates.io-index"' \
  'source = "sparse+https://mirror.example/cargo/"'
check go.sum \
  'golang.org/x/net v0.1.0 h1:00=' \
  'mirror.example/x/net v0.1.0 h1:00='
check composer.lock \
  '{"packages": [{"dist": {"url": "https://api.github.com/a"}, "funding": [{"url": "https://sponsor.example"}]}]}' \
  '{"packages-dev": [{"dist": {"url": "https://mirror.example/a.zip"}}]}'

echo "lockfile host check tests passed"
