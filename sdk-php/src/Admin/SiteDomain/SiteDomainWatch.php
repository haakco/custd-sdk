<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteDomainWatch names the values of SiteDomain.watch: what Custd checks about a domain.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteDomainWatch
{
    public const WEBSITE = 'website';
    /** DNS only, for a domain with no website. */
    public const RECORDS = 'records';
}
