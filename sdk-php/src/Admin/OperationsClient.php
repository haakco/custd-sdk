<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * OperationsClient is the platform operator's repair surface: row-level security reconciliation, scheduled
 * tasks, background jobs, system status, SDK usage and ingest claims.
 */
final class OperationsClient
{
    use ApiClient;
    use OperationsClientOperations;
}
