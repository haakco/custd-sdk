<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;
use HaakCo\Custd\Admin\App\AppRealtimeGrantRequest;
use HaakCo\Custd\Admin\App\AppRealtimePublishBatch;
use HaakCo\Custd\Admin\App\AppRealtimePublishResult;
use HaakCo\Custd\Admin\App\AppRealtimeStatus;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

/**
 * Live channel updates and short-lived listen-only grants for an application.
 */
final readonly class AppRealtimeClient
{
    public function __construct(private AdminAppClient $apps)
    {
    }

    public function publishChanges(
        string $slug,
        AppRealtimePublishBatch $batch,
        ?float $timeoutSeconds = null,
    ): AppRealtimePublishResult {
        return $this->apps->publishRealtimeChanges($slug, $batch, $timeoutSeconds);
    }

    public function createGrant(string $slug, AppRealtimeGrantRequest $request): AppRealtimeGrant
    {
        return $this->apps->createRealtimeGrant($slug, $request);
    }

    public function getStatus(string $slug): AppRealtimeStatus
    {
        return $this->apps->getRealtimeStatus($slug);
    }
}
