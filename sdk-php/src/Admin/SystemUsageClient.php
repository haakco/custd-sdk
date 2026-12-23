<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * SystemUsageClient reads attributed usage across tenants through the system-administrator
 * `/usage` and `/usage/export` routes. A tenant reads its own usage with {@see UsageClient}.
 */
final class SystemUsageClient
{
    use ApiClient;
    use SystemUsageClientOperations;
}
