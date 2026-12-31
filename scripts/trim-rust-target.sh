#!/usr/bin/env bash
# Keep the Rust target directory bounded. Cargo never deletes the outputs of an earlier version, profile or feature set,
# so past the soft limit this drops every output of the SDK itself and keeps the compiled dependencies. If the directory
# still exceeds the hard limit afterward (for example stale CI caches), it runs a full `cargo clean`.
#
# `cargo clean` waits for a build that uses the folder, but not for a `cargo test` that is past building: it would lose
# the programs it still has to start. So while any cargo, rustc, clippy-driver or test binary uses this checkout or
# target directory, this leaves the folder for the next run.
set -euo pipefail

sdk_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../sdk-rust" && pwd -P)"
cd "$sdk_dir"

limit_mb="${TRIM_RUST_TARGET_LIMIT_MB:-6144}"
hard_limit_mb="${TRIM_RUST_TARGET_HARD_LIMIT_MB:-12288}"

raw_target="${CARGO_TARGET_DIR:-target}"
case "$raw_target" in
  /*) target_dir="$raw_target" ;;
  *)  target_dir="$sdk_dir/$raw_target" ;;
esac
[ -d "$target_dir" ] || exit 0
target_dir="$(cd "$target_dir" && pwd -P)"

lock_key() {
  if command -v sha256sum >/dev/null 2>&1; then
    printf '%s' "$1" | sha256sum | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    printf '%s' "$1" | shasum -a 256 | cut -d' ' -f1
  else
    printf '%s' "$1" | cksum | awk '{print $1 "-" $2}'
  fi
}

acquire_lock() {
  local key
  key="$(lock_key "$target_dir")"
  local lock_base="${TMPDIR:-/tmp}/custd-trim-rust-target-${key}"
  if command -v flock >/dev/null 2>&1; then
    exec 9>"${lock_base}.lock"
    if ! flock -n 9; then
      echo "$target_dir is already being trimmed by another run; skipping"
      exit 0
    fi
  else
    local lock_dir="${lock_base}.lockdir"
    if ! mkdir "$lock_dir" 2>/dev/null; then
      echo "$target_dir is already being trimmed by another run; skipping"
      exit 0
    fi
    trap 'rmdir "'"$lock_dir"'" 2>/dev/null || true' EXIT
  fi
}

# Returns 0 if any active cargo/rustc/clippy-driver/test binary references this checkout or target directory,
# or if the process inspection itself fails (fail closed). Returns 1 only when confirmed idle.
target_in_use() {
  if [ -d /proc/self ]; then
    if [ ! -r /proc ]; then
      echo "cannot inspect /proc; skipping trim to avoid racing an active build" >&2
      return 0
    fi
    local proc pid comm cwd exe cmdline fd fd_target
    for proc in /proc/[0-9]*; do
      [ -d "$proc" ] || continue
      pid="${proc#/proc/}"
      [ "$pid" = "$$" ] && continue
      exe="$(readlink "$proc/exe" 2>/dev/null || true)"
      case "$exe" in
        "$target_dir"/*) return 0 ;;
      esac
      comm="$(cat "$proc/comm" 2>/dev/null || true)"
      case "$comm" in
        cargo|rustc|clippy-driver)
          cwd="$(readlink "$proc/cwd" 2>/dev/null || true)"
          case "$cwd" in
            "$sdk_dir"|"$sdk_dir"/*|"$target_dir"|"$target_dir"/*) return 0 ;;
          esac
          cmdline="$(tr '\0' ' ' < "$proc/cmdline" 2>/dev/null || true)"
          case "$cmdline" in
            *"$target_dir"*|*"$sdk_dir"*|*"sdk-rust/Cargo.toml"*) return 0 ;;
          esac
          for fd in "$proc"/fd/*; do
            fd_target="$(readlink "$fd" 2>/dev/null || true)"
            case "$fd_target" in
              "$target_dir"/*) return 0 ;;
            esac
          done
          ;;
      esac
    done
    return 1
  fi

  if ! command -v lsof >/dev/null 2>&1; then
    echo "neither /proc nor lsof is available; skipping trim to avoid racing an active build" >&2
    return 0
  fi
  local lsof_status=0
  local lsof_out
  lsof_out="$(lsof +D "$target_dir" 2>/dev/null)" || lsof_status=$?
  if [ "$lsof_status" -eq 0 ] && [ -n "$lsof_out" ]; then
    return 0
  fi
  if [ "$lsof_status" -gt 1 ]; then
    echo "lsof failed (status $lsof_status); skipping trim to avoid racing an active build" >&2
    return 0
  fi
  if command -v ps >/dev/null 2>&1; then
    local ps_out
    if ! ps_out="$(ps -eo comm=,args= 2>/dev/null)"; then
      echo "ps failed; skipping trim to avoid racing an active build" >&2
      return 0
    fi
    if printf '%s\n' "$ps_out" | grep -E '(^|/)(cargo|rustc|clippy-driver)[[:space:]]' | grep -qF -e "$target_dir" -e "$sdk_dir" -e "sdk-rust/Cargo.toml"; then
      return 0
    fi
  fi
  return 1
}

dir_size_mb() {
  [ -d "$target_dir" ] || { echo 0; return; }
  echo "$(($(command du -sk "$target_dir" | cut -f1) / 1024))"
}

acquire_lock

size_mb="$(dir_size_mb)"
[ "$size_mb" -gt "$limit_mb" ] || exit 0
if target_in_use; then
  echo "$target_dir is ${size_mb} MB, over ${limit_mb} MB; another build or test is using it, so the next run trims it"
  exit 0
fi

echo "$target_dir is ${size_mb} MB, over ${limit_mb} MB; dropping the SDK's own old outputs"
CARGO_TARGET_DIR="$target_dir" cargo clean -p custd-sdk

size_mb="$(dir_size_mb)"
if [ "$size_mb" -gt "$hard_limit_mb" ]; then
  echo "$target_dir is still ${size_mb} MB, over hard cap ${hard_limit_mb} MB; running full cargo clean"
  CARGO_TARGET_DIR="$target_dir" cargo clean
fi
