#!/usr/bin/env bash
# Print one release secret from Infisical (prod /custd-sdk) for release-mirrors.yml to capture.
# Needs INFISICAL_CLIENT_ID and INFISICAL_CLIENT_SECRET. The CLI reads them, and the access token,
# from its environment, so no credential reaches the process list.
set -euo pipefail

name="${1:?usage: scripts/read-release-secret.sh <secret-name>}"
: "${INFISICAL_CLIENT_ID:?INFISICAL_CLIENT_ID is required}"
: "${INFISICAL_CLIENT_SECRET:?INFISICAL_CLIENT_SECRET is required}"
domain="https://secrets.k8.haak.co/api"

infisical() { "$HOME/.local/bin/mise" exec infisical@0.45.20 -- infisical "$@"; }

INFISICAL_TOKEN="$(INFISICAL_UNIVERSAL_AUTH_CLIENT_ID="$INFISICAL_CLIENT_ID" \
  INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET="$INFISICAL_CLIENT_SECRET" \
  infisical login --method=universal-auth --domain="$domain" --plain --silent)"
export INFISICAL_TOKEN

value="$(infisical secrets get "$name" --projectId=952c94fb-3c39-4384-8087-2e459812bc3d \
  --env=prod --path=/custd-sdk --domain="$domain" --plain --silent)"
if [[ -z "$value" ]]; then
  echo "::error::$name was not loaded from Infisical /custd-sdk" >&2
  exit 1
fi
printf '%s\n' "$value"
