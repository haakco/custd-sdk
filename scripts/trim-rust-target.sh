#!/usr/bin/env bash
# Keep sdk-rust/target bounded. Cargo never deletes the outputs of an earlier version, profile or feature set, so past the
# limit this drops every output of the SDK itself and keeps the compiled dependencies.
#
# `cargo clean` waits for a build that uses the folder, but not for a `cargo test` that is past building: it would lose
# the programs it still has to start. So while another cargo works in this checkout, this leaves the folder for the next run.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../sdk-rust"
limit_mb=6144

cargo_folders() {
  if [ -d /proc/self ]; then
    local process
    for process in /proc/[0-9]*; do
      if [ "$(cat "$process/comm" 2>/dev/null)" = cargo ]; then readlink "$process/cwd" || true; fi
    done
  else
    lsof -a -c cargo -d cwd -Fn | sed -n 's/^n//p'
  fi
}

[ -d target ] || exit 0
size_mb=$(($(du -sk target | cut -f1) / 1024))
[ "$size_mb" -gt "$limit_mb" ] || exit 0
if cargo_folders | grep -qxF "$(pwd -P)"; then
  echo "sdk-rust/target is ${size_mb} MB, over ${limit_mb} MB; another cargo is using it, so the next run trims it"
  exit 0
fi
echo "sdk-rust/target is ${size_mb} MB, over ${limit_mb} MB; dropping the SDK's own old outputs"
cargo clean -p custd-sdk
