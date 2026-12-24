#!/usr/bin/env bash
# Installs the Laravel package's dependencies with haakco/custd-sdk taken from this checkout, so its tests cover the SDK
# they ship with and a new SDK feature needs no earlier release.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
manifest_dir="$(mktemp -d)"
trap 'rm -rf "$manifest_dir"' EXIT

jq --arg path "$repo_root" --arg version "$(<"$repo_root/VERSION")" \
  '.repositories = [{type: "path", url: $path, options: {versions: {"haakco/custd-sdk": $version}}}]' \
  "$repo_root/laravel-package/composer.json" >"$manifest_dir/composer.json"

cd "$repo_root/laravel-package"
COMPOSER="$manifest_dir/composer.json" composer update --no-interaction --no-progress
