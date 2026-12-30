#!/usr/bin/env bash
# Compile the Rust SDK as apps that use one part of it do: with no feature, and with each feature alone. `just test-rust`
# compiles them together. Fails too when `full` leaves an API area out, because the default must stay the whole client.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../sdk-rust"
features="$(cargo metadata --no-deps --format-version 1 | python3 -c '
import json, sys

[package] = json.load(sys.stdin)["packages"]
features = package["features"]
opt_in = {"testing", "realtime", "tracing-capture"}
missing = set(features) - {"default", "full"} - opt_in - set(features["full"])
if missing or features["default"] != ["full"]:
    sys.exit(f"sdk-rust/Cargo.toml: default must be full, and full must hold every API area; missing: {sorted(missing)}")
print(*sorted(set(features) - {"default", "full"}))
')"

# Lints are capped as Cargo caps them for an app's git dependency: a helper that only another feature calls is unused here.
for feature in "" $features; do
  echo "sdk-rust with ${feature:-no feature}"
  cargo rustc --quiet --lib --profile check --no-default-features --features "$feature" -- --cap-lints allow
done
