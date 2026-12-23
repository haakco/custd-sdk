<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SiteRankings offers beside its fields. */
trait SiteRankingsHelpers
{
    /** How many keywords a Site may track. */
    public const MAX_KEYWORDS = 50;

    /** The days read when none are asked for. */
    public const DEFAULT_DAYS = 28;

    /** The most days one read covers. */
    public const MAX_DAYS = 90;
}
