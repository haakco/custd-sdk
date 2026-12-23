<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteAuditPageList offers beside its fields. */
trait SiteAuditPageListHelpers
{
    /** The page size the server uses when none is asked for. */
    public const DEFAULT_LIMIT = 50;

    /** The largest page size the server accepts. */
    public const MAX_LIMIT = 200;
}
