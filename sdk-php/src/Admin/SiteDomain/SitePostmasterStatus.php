<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SitePostmasterStatus describes a daily Google Postmaster reading or overall summary status. */
final class SitePostmasterStatus
{
    public const OK = 'ok';
    public const NO_DATA = 'no_data';
    public const STALE = 'stale';
    public const NOT_ENROLLED = 'not_enrolled';
}
