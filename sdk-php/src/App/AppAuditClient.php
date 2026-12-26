<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\AppAuditEventBatch;
use HaakCo\Custd\Admin\App\AppWriteResult;
use HaakCo\Custd\Admin\App\OrgAuditListResponse;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

/**
 * Record application audit events.
 */
final readonly class AppAuditClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function recordEvents(string $slug, AppAuditEventBatch $batch): AppWriteResult
    {
        return $this->apps->recordAuditEvents($slug, $batch);
    }

    public function recordEnvironmentEvents(AppAuditEventBatch $batch, ?string $environmentId = null): AppWriteResult
    {
        $envId = trim($environmentId ?? $this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException('custd: environmentId is required for environment audit events');
        }

        return $this->apps->recordEnvironmentAuditEvents($envId, $batch);
    }

    public function listOrgEvents(
        string $organisationId,
        ?string $actorSubject = null,
        ?string $action = null,
        ?string $resourceType = null,
        ?int $limit = null,
    ): OrgAuditListResponse {
        $envId = trim($this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException('custd: environmentId is required for org audit events');
        }

        return $this->apps->listEnvironmentOrgAuditEvents(
            $envId,
            $organisationId,
            $actorSubject,
            $action,
            $resourceType,
            $limit,
        );
    }
}
