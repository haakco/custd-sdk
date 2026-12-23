<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * TimePlanClient owns the tenant-scoped time-plan lifecycle and run controls.
 * The server remains authoritative for allocation and command results.
 */
final class TimePlanClient
{
    use ApiClient;
    use TimePlanClientOperations;
}
