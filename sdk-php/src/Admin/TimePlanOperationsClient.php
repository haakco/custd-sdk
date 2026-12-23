<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * TimePlanOperationsClient reads time-plan operational state, published versions and run reports, and repairs
 * runs and the outbox.
 */
final class TimePlanOperationsClient
{
    use ApiClient;
    use TimePlanOperationsClientOperations;
}
