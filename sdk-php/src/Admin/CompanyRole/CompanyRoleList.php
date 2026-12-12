<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

use HaakCo\Custd\Fields;

/** CompanyRoleList is a company's roles, built-in first, with every permission a company role may hold. */
final readonly class CompanyRoleList
{
    /**
     * @param list<CompanyRole> $roles
     * @param list<CompanyRolePermission> $assignablePermissions
     */
    public function __construct(
        public string $companySlug,
        public array $roles,
        public array $assignablePermissions,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companySlug'),
            array_map(CompanyRole::fromPayload(...), Fields::objects($payload, 'roles')),
            array_map(CompanyRolePermission::fromPayload(...), Fields::objects($payload, 'assignablePermissions')),
        );
    }
}
