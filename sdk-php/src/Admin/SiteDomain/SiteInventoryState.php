<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteInventoryState names the values of inventoryState on SiteWebDomain and SiteGapCompetitor.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteInventoryState
{
    public const NEVER_CRAWLED = 'never_crawled';
    public const PENDING = 'pending';
    public const CRAWLED = 'crawled';
    public const FAILED = 'failed';
}
