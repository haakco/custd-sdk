<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\CompanyRole\SuperuserList;

/**
 * SuperuserClient grants and removes the platform superuser role. It needs platform authority, and every call returns
 * the updated list.
 */
final class SuperuserClient
{
    private const PATH = '/api/v1/admin/superusers';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** List every current superuser. */
    public function list(): SuperuserList
    {
        return SuperuserList::fromPayload($this->http->object('GET', self::PATH));
    }

    /** Make a person a superuser. */
    public function grant(string $userUuid): SuperuserList
    {
        return SuperuserList::fromPayload($this->http->object('PUT', self::PATH . '/' . rawurlencode($userUuid)));
    }

    /** Take the superuser role from a person; the server refuses to remove the last superuser. */
    public function remove(string $userUuid): SuperuserList
    {
        return SuperuserList::fromPayload($this->http->object('DELETE', self::PATH . '/' . rawurlencode($userUuid)));
    }
}
