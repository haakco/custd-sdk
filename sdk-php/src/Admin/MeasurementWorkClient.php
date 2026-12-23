<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * MeasurementWorkClient changes a measurement project after it is created: its runs, series, targets, estimates,
 * imports, calibration exercises and decision models.
 */
final class MeasurementWorkClient
{
    use ApiClient;
    use MeasurementWorkClientOperations;
}
