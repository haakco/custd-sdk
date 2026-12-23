<?php

declare(strict_types=1);

namespace HaakCo\Custd\Reporting;

use HaakCo\Custd\Admin\ApiClient;

/**
 * DashboardDataClient lists the reporting dashboards and builds their data generations and completed-run exports
 * on the Analytics API.
 */
final class DashboardDataClient
{
    use ApiClient;
    use DashboardDataClientOperations;
}
