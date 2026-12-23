<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteSearchValue offers beside its fields. */
trait SiteSearchValueHelpers
{
    /** The days read when none are asked for. */
    public const DEFAULT_DAYS = 28;

    public const MAX_DAYS = 90;

    /** How many goal event types one read names. */
    public const MAX_GOALS = 5;

    /** The most pages one read returns. */
    public const MAX_PAGES = 50;
}
