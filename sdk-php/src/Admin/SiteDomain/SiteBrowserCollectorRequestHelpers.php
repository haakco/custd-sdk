<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteBrowserCollectorRequest offers beside its fields. */
trait SiteBrowserCollectorRequestHelpers
{
    public static function enable(string $environment): self
    {
        return new self(SiteBrowserCollectorMode::ENABLED, $environment);
    }

    public static function disable(): self
    {
        return new self(SiteBrowserCollectorMode::DISABLED, null);
    }
}
