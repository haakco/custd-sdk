<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteFindingImpact offers beside its fields. */
trait SiteFindingImpactHelpers
{
    /** The window the server uses when none is asked for. */
    public const DEFAULT_DAYS = 28;

    public const MIN_DAYS = 7;

    public const MAX_DAYS = 90;
}
