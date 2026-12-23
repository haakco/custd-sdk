<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * ReportingGenerationClient reads and rolls back published reporting-pack generations and restarts a draft.
 */
final class ReportingGenerationClient
{
    use ApiClient;
    use ReportingGenerationClientOperations;
}
