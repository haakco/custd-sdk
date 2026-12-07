#!/usr/bin/env bash
# Get Composer and every PHP package through the package cache of the cluster this runner is in.
# The runner sets COMPOSER_REPO.
set -euo pipefail
: "${COMPOSER_REPO:?The runner did not provide COMPOSER_REPO}"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
packagist="${COMPOSER_REPO%/}"
github="${packagist%/*}/mise-github"
locks=(composer.lock */composer.lock)

if grep -nE 'https?://[^"/]*haak\.co' "${locks[@]}"; then
  echo '::error::A composer.lock names a private package cache. Resolve it again with no mirror configured.' >&2
  exit 1
fi

# The image's Composer 2.8.9 rejects the current GITHUB_TOKEN format.
curl -fsSL "$github/composer/composer/releases/download/2.11.3/composer.phar" -o /tmp/composer.phar
echo '04f8b003da4e3a2459056591fbfebd02b4dc3e5adeb158616b90cf55a65113ec  /tmp/composer.phar' | sha256sum -c -
sudo install -m 0755 /tmp/composer.phar "$(command -v composer)"

composer config --global secure-http false
composer config --global repositories.packagist.org composer "$packagist"
# Composer takes locked packages from the URL in the lock, so send GitHub's through the cache.
sed -i -E "s#https://api\.github\.com/repos/([^/\"]+/[^/\"]+)/zipball/([0-9a-f]+)#$github/\1/archive/\2.zip#" "${locks[@]}"
