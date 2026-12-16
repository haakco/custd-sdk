<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\Impersonation\ImpersonationSession;
use HaakCo\Custd\Admin\Impersonation\ImpersonationSessionCreateRequest;
use HaakCo\Custd\Admin\Impersonation\ImpersonationSessionEnd;
use HaakCo\Custd\Admin\Impersonation\ImpersonationSessionListResponse;

/**
 * ImpersonationClient runs sessions in which an operator acts as one of a tenant's users.
 */
final class ImpersonationClient
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * List impersonation sessions.
     */
    public function listImpersonationSessions(): ImpersonationSessionListResponse
    {
        return ImpersonationSessionListResponse::fromPayload($this->http->object('GET', '/api/v1/admin/impersonation-sessions', [], null));
    }

    /**
     * Start an impersonation session.
     */
    public function startImpersonation(ImpersonationSessionCreateRequest $request): ImpersonationSession
    {
        return ImpersonationSession::fromPayload($this->http->object('POST', '/api/v1/admin/impersonation-sessions', [], $request->serialise()));
    }

    /**
     * End the operator's own impersonation session.
     */
    public function stopImpersonation(string $impersonationSessionUuid): ImpersonationSessionEnd
    {
        return ImpersonationSessionEnd::fromPayload($this->http->object('POST', '/api/v1/admin/impersonation-sessions/' . rawurlencode($impersonationSessionUuid) . '/stop', [], null));
    }

    /**
     * End another operator's impersonation session.
     */
    public function terminateImpersonation(string $impersonationSessionUuid): ImpersonationSessionEnd
    {
        return ImpersonationSessionEnd::fromPayload($this->http->object('POST', '/api/v1/admin/impersonation-sessions/' . rawurlencode($impersonationSessionUuid) . '/terminate', [], null));
    }
}
