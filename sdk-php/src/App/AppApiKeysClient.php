<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\CreatedKeyResponse;
use HaakCo\Custd\Admin\App\CreateKeyRequest;
use HaakCo\Custd\Admin\App\KeyListResponse;
use HaakCo\Custd\Admin\App\VerifyKeyRequest;
use HaakCo\Custd\Admin\App\VerifyKeyResponse;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

final readonly class AppApiKeysClient
{
    public function __construct(
        private AdminAppClient $apps,
        private string $environmentId = '',
    ) {
    }

    public function create(string $organisationId, CreateKeyRequest $request): CreatedKeyResponse
    {
        return $this->apps->createEnvironmentOrgAPIKey($this->requireEnv('apiKeys.create'), $organisationId, $request);
    }

    public function list(string $organisationId): KeyListResponse
    {
        return $this->apps->listEnvironmentOrgAPIKeys($this->requireEnv('apiKeys.list'), $organisationId);
    }

    /** $actorSubject is the signed-in person acting: Custd refuses a server that names nobody. */
    public function revoke(string $organisationId, string $keyId, string $actorSubject): void
    {
        $this->apps->revokeEnvironmentOrgAPIKey(
            $this->requireEnv('apiKeys.revoke'),
            $organisationId,
            $keyId,
            $actorSubject,
        );
    }

    public function verify(#[\SensitiveParameter] string $rawKey): VerifyKeyResponse
    {
        return $this->apps->verifyEnvironmentAPIKey(
            $this->requireEnv('apiKeys.verify'),
            new VerifyKeyRequest(key: $rawKey),
        );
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
