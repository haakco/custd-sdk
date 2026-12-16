<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomain;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainAddRequest;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainException;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExceptionList;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExceptionListQuery;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainExceptionRequest;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainHeldNameList;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainList;
use HaakCo\Custd\Admin\ProtectedDomain\ProtectedDomainListQuery;

/**
 * ProtectedDomainClient is the platform operator's control of protected names and the companies allowed to
 * use one. It needs `platform.protected_domains.manage`.
 */
final class ProtectedDomainClient
{
    private const PATH = '/api/v1/admin/protected-domains';

    private const EXCEPTIONS_PATH = '/api/v1/admin/protected-domain-exceptions';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * List protected names.
     */
    public function list(ProtectedDomainListQuery $query = new ProtectedDomainListQuery()): ProtectedDomainList
    {
        return ProtectedDomainList::fromPayload($this->http->object('GET', self::PATH, $query->query()));
    }

    /**
     * Protect a name. Repeating it returns the existing name.
     */
    public function add(ProtectedDomainAddRequest $request): ProtectedDomain
    {
        return ProtectedDomain::fromPayload($this->http->object('POST', self::PATH, [], $request->serialise()));
    }

    /**
     * Stop protecting a name staff added; a ranking name is refused.
     */
    public function remove(string $protectedDomainUuid, string $reason): void
    {
        $this->http->none('DELETE', self::PATH . '/' . rawurlencode($protectedDomainUuid), [], ['reason' => $reason]);
    }

    /**
     * List the names companies already use that a protected name covers.
     */
    public function listHeldNames(): ProtectedDomainHeldNameList
    {
        return ProtectedDomainHeldNameList::fromPayload($this->http->object('GET', self::PATH . '/held'));
    }

    /**
     * List the companies allowed to use a protected name.
     */
    public function listExceptions(ProtectedDomainExceptionListQuery $query = new ProtectedDomainExceptionListQuery()): ProtectedDomainExceptionList
    {
        return ProtectedDomainExceptionList::fromPayload($this->http->object('GET', self::EXCEPTIONS_PATH, $query->query()));
    }

    /**
     * Allow a company to use a protected name. Repeating it returns the existing exception.
     */
    public function allowException(ProtectedDomainExceptionRequest $request): ProtectedDomainException
    {
        return ProtectedDomainException::fromPayload($this->http->object('POST', self::EXCEPTIONS_PATH, [], $request->serialise()));
    }

    /**
     * Withdraw a company's exception.
     */
    public function withdrawException(string $exceptionUuid, string $reason): void
    {
        $this->http->none('DELETE', self::EXCEPTIONS_PATH . '/' . rawurlencode($exceptionUuid), [], ['reason' => $reason]);
    }
}
