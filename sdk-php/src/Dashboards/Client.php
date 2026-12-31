<?php

declare(strict_types=1);

namespace HaakCo\Custd\Dashboards;

use HaakCo\Custd\Admin\ApiClient;

/**
 * Client for Custd Dashboards API (/api/v1/dashboards): saved and built-in operational dashboards,
 * panel queries and read-only share links.
 */
final class Client
{
    use ApiClient;
    use ClientOperations;
}
