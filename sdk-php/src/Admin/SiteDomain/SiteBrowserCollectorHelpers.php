<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteBrowserCollector offers beside its fields. */
trait SiteBrowserCollectorHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if ($this->mode === SiteBrowserCollectorMode::ENABLED && $this->browserKey === null) {
            throw new \UnexpectedValueException('custd: response field browserKey is required');
        }
    }
}
