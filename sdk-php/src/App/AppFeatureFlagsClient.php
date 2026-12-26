<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\FeatureFlag;
use HaakCo\Custd\Admin\App\FeatureFlagListResponse;
use HaakCo\Custd\Admin\App\OrgFeatureFlagsResponse;
use HaakCo\Custd\Admin\App\UpsertFeatureFlagRequest;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

final readonly class AppFeatureFlagsClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function list(): FeatureFlagListResponse
    {
        return $this->apps->listEnvironmentFeatureFlags($this->requireEnv('featureFlags.list'));
    }

    public function upsert(
        string $flagKey,
        UpsertFeatureFlagRequest $request = new UpsertFeatureFlagRequest(),
    ): FeatureFlag {
        return $this->apps->upsertEnvironmentFeatureFlag(
            $this->requireEnv('featureFlags.upsert'),
            $flagKey,
            $request,
        );
    }

    public function delete(string $flagKey): void
    {
        $this->apps->deleteEnvironmentFeatureFlag($this->requireEnv('featureFlags.delete'), $flagKey);
    }

    public function listForOrg(string $organisationId): OrgFeatureFlagsResponse
    {
        return $this->apps->listEnvironmentOrgFeatureFlags(
            $this->requireEnv('featureFlags.listForOrg'),
            $organisationId,
        );
    }

    public function isEnabled(string $organisationId, string $flagKey, bool $default = false): bool
    {
        $response = $this->listForOrg($organisationId);
        foreach ($response->flags as $flag) {
            if ($flag->flagKey === $flagKey) {
                return $flag->enabled;
            }
        }

        return $default;
    }

    private function requireEnv(string $operation): string
    {
        $envId = trim($this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException("custd: environmentId is required for {$operation}");
        }

        return $envId;
    }
}
