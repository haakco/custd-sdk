#!/usr/bin/env bash
# Point Composer at the package cache of the cluster this runner is in (COMPOSER_REPO, set by the runner).
# The lock files save download URLs from whichever cache resolved them, so rewrite those too.
set -euo pipefail
: "${COMPOSER_REPO:?The runner did not provide COMPOSER_REPO}"
cd "$(dirname "${BASH_SOURCE[0]}")/.."

composer config --global secure-http false
composer config --global repositories.packagist composer "${COMPOSER_REPO%/}"
sed -i -E "s#https?://[^/\"]+/repository/composer-packagist/#${COMPOSER_REPO%/}/#" composer.lock sdk-php/composer.lock
