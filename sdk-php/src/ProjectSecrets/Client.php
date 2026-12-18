<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Admin\ApiHttp;

/**
 * Client for Custd Project Secrets API (/api/v1/project-secrets): write-only project environment
 * secrets and consumer bindings. Responses never include secret plaintext.
 */
final class Client
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** Create or rotate a write-only project secret. */
    public function putProjectSecret(
        string $projectId,
        string $envId,
        string $name,
        PutSecretRequest $request,
        ?string $companyId = null,
    ): SecretMetadata {
        return SecretMetadata::fromPayload($this->http->object(
            'PUT',
            self::secretsPath($projectId, $envId) . '/' . rawurlencode($name),
            ['companyId' => $companyId],
            $request->serialise(),
        ));
    }

    /** List redacted project secret metadata for an environment. */
    public function listProjectSecrets(
        string $projectId,
        string $envId,
        ?string $companyId = null,
    ): ListSecretsResponse {
        return ListSecretsResponse::fromPayload($this->http->object(
            'GET',
            self::secretsPath($projectId, $envId),
            ['companyId' => $companyId],
        ));
    }

    /** Delete a project secret and erase its encrypted objects. */
    public function deleteProjectSecret(
        string $projectId,
        string $envId,
        string $secretId,
        ?string $companyId = null,
    ): DeleteSecretResponse {
        return DeleteSecretResponse::fromPayload($this->http->object(
            'DELETE',
            self::secretsPath($projectId, $envId) . '/' . rawurlencode($secretId),
            ['companyId' => $companyId],
        ));
    }

    /** Bind a consumer service and scope reference to a project secret. */
    public function createProjectSecretBinding(
        string $projectId,
        string $envId,
        string $secretId,
        CreateBindingRequest $request,
        ?string $companyId = null,
    ): BindingMetadata {
        return BindingMetadata::fromPayload($this->http->object(
            'POST',
            self::secretsPath($projectId, $envId) . '/' . rawurlencode($secretId) . '/bindings',
            ['companyId' => $companyId],
            $request->serialise(),
        ));
    }

    /** Revoke a secret consumer binding. */
    public function revokeProjectSecretBinding(
        string $projectId,
        string $envId,
        string $secretId,
        string $bindingId,
        ?string $companyId = null,
    ): RevokeBindingResponse {
        return RevokeBindingResponse::fromPayload($this->http->object(
            'DELETE',
            self::secretsPath($projectId, $envId) . '/' . rawurlencode($secretId) . '/bindings/' . rawurlencode($bindingId),
            ['companyId' => $companyId],
        ));
    }

    private static function secretsPath(string $projectId, string $envId): string
    {
        return '/api/v1/project-secrets/projects/' . rawurlencode($projectId)
            . '/environments/' . rawurlencode($envId)
            . '/secrets';
    }
}
