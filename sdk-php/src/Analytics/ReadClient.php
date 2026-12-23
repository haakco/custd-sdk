<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics;

use HaakCo\Custd\Admin\ApiClient;

/**
 * ReadClient reads the tenant's event overview beside the event query: the realtime active-visitor count, the
 * stored-event summary, the per-day event count, and the telemetry traces, logs, service health and saved queries.
 */
final class ReadClient
{
    use ApiClient;
    use ReadClientOperations;
}
