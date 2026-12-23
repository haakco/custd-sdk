<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics;

use HaakCo\Custd\Admin\ApiClient;

/**
 * MeasurementClient reads measurement analysis on the Analytics API: the overview, prediction definitions and
 * their results, project forecasts and decision simulations.
 */
final class MeasurementClient
{
    use ApiClient;
    use MeasurementClientOperations;
}
