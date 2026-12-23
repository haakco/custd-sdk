<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What CreateSiteDomainRequest offers beside its fields. */
trait CreateSiteDomainRequestHelpers
{
    /**
     * Claim a host without naming its Site: a site-bound credential's own, or the Site Custd places it on.
     *
     * @param SiteDomainWatch::*|null $watch
     * @param SiteDomainAddressKind::*|null $addressKind
     */
    public static function forOwnSite(string $host, ?string $watch = null, ?string $addressKind = null): self
    {
        return new self(null, $host, $watch, $addressKind);
    }
}
