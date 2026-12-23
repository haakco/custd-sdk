<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

/** The signals a saved telemetry query searches. */
final class SavedQuerySignal
{
    public const TRACES = 'traces';

    public const LOGS = 'logs';

    public const INCIDENTS = 'incidents';
}
