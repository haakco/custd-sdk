<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteSearchQueryKind names the values of SiteSearchRow.queryKind.
 * A value Custd adds later still decodes as a plain string.
 */
final class SiteSearchQueryKind
{
    public const SEARCH = 'search';
    public const URL = 'url';
    public const BRAND_NAVIGATIONAL = 'brand_navigational';
}
