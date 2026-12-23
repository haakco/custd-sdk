<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** What SearchPoolQueryPage offers beside its fields. */
trait SearchPoolQueryPageHelpers
{
    /** The queries read when no limit is asked for. */
    public const DEFAULT_LIMIT = 50;

    /** The most queries one read returns. */
    public const MAX_LIMIT = 200;

    /** The longest search text accepted. */
    public const MAX_SEARCH_LENGTH = 100;
}
