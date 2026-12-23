<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** How much of a service route Custd observes. */
final class TelemetryCoverage
{
    public const INSTRUMENTED = 'instrumented';

    public const SAMPLED = 'sampled';

    public const UNINSTRUMENTED = 'uninstrumented';

    public const NO_RECENT_DATA = 'no_recent_data';
}
