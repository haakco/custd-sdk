<?php

declare(strict_types=1);

namespace HaakCo\Custd\Alerts;

use HaakCo\Custd\Admin\ApiClient;

/**
 * Client for Custd Alerts API (/api/v1/alerts): metric and log alert rules, active alerts, transition history,
 * recurring quiet times and one-off silences.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
