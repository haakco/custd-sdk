<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\CompanyRole\CompanyRole;
use HaakCo\Custd\Admin\CompanyRole\CompanyRoleCreateRequest;
use HaakCo\Custd\Admin\CompanyRole\CompanyRoleDeleteResult;
use HaakCo\Custd\Admin\CompanyRole\CompanyRoleList;
use HaakCo\Custd\Admin\CompanyRole\CompanyRoleUpdateRequest;

/**
 * CompanyRoleClient manages the roles a company assigns to its members: built-in roles, shown as templates to copy,
 * and roles the company defines. Omit companySlug to act in your own company; platform callers name it.
 */
final class CompanyRoleClient
{
    private const PATH = '/api/v1/admin/company-roles';

    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /** List a company's roles, built-in first, and every permission a company role may hold. */
    public function list(?string $companySlug = null): CompanyRoleList
    {
        return CompanyRoleList::fromPayload($this->http->object('GET', self::PATH, ['companySlug' => $companySlug]));
    }

    /** Get one company role. */
    public function get(string $roleSlug, ?string $companySlug = null): CompanyRole
    {
        return CompanyRole::fromPayload($this->http->object('GET', self::rolePath($roleSlug), ['companySlug' => $companySlug]));
    }

    /** Create a company-defined role. */
    public function create(CompanyRoleCreateRequest $request, ?string $companySlug = null): CompanyRole
    {
        return CompanyRole::fromPayload($this->http->object('POST', self::PATH, ['companySlug' => $companySlug], $request->serialise()));
    }

    /** Replace a company-defined role's name, description and permissions. */
    public function update(string $roleSlug, CompanyRoleUpdateRequest $request, ?string $companySlug = null): CompanyRole
    {
        return CompanyRole::fromPayload($this->http->object('PUT', self::rolePath($roleSlug), ['companySlug' => $companySlug], $request->serialise()));
    }

    /** Delete a company-defined role and take it from every member who held it. */
    public function delete(string $roleSlug, ?string $companySlug = null): CompanyRoleDeleteResult
    {
        return CompanyRoleDeleteResult::fromPayload($this->http->object('DELETE', self::rolePath($roleSlug), ['companySlug' => $companySlug]));
    }

    private static function rolePath(string $roleSlug): string
    {
        return self::PATH . '/' . rawurlencode($roleSlug);
    }
}
