<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\AppUsageBatch;
use HaakCo\Custd\Admin\App\AppWriteResult;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

/**
 * Record application usage facts.
 */
final readonly class AppUsageClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function record(string $slug, AppUsageBatch $batch): AppWriteResult
    {
        return $this->apps->recordUsage($slug, $batch);
    }

    public function recordEnvironment(AppUsageBatch $batch, ?string $environmentId = null): AppWriteResult
    {
        $envId = trim($environmentId ?? $this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException('custd: environmentId is required for environment usage');
        }

        return $this->apps->recordEnvironmentUsage($envId, $batch);
    }
}
