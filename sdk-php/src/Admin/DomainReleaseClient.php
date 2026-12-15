<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\DomainRelease\DomainHolderList;
use HaakCo\Custd\Admin\DomainRelease\DomainRelease;
use HaakCo\Custd\Admin\DomainRelease\DomainReleaseRequest;

/**
 * DomainReleaseClient lets HaakCo staff release a name one company holds, so another company can prove and hold
 * it. It needs `platform.domains.release`.
 */
final class DomainReleaseClient
{
    private const HOLDERS_PATH = '/api/v1/admin/domain-holders';

    private const RELEASES_PATH = '/api/v1/admin/domain-releases';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * List every company's holdings of the exact name. It changes nothing, so it is the dry run of a release.
     */
    public function listDomainHolders(string $name): DomainHolderList
    {
        return DomainHolderList::fromPayload($this->http->object('GET', self::HOLDERS_PATH, ['name' => $name]));
    }

    /**
     * Release every holding the company has of the name. DomainReleaseProblemCode::IN_USE and ROUTE_UNKNOWN release
     * nothing; repeating a release finishes one left part done.
     */
    public function releaseDomain(DomainReleaseRequest $request): DomainRelease
    {
        return DomainRelease::fromPayload($this->http->object('POST', self::RELEASES_PATH, [], $request->serialise()));
    }
}
