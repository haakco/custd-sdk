<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

/**
 * CompanyRoleUpdateRequest replaces a company role's name, description and permissions. Groups grant every
 * company-role permission in each named group; permissions add single ones.
 */
final readonly class CompanyRoleUpdateRequest
{
    /**
     * @param list<string> $groups
     * @param list<string> $permissions
     */
    public function __construct(
        public string $name,
        public string $description = '',
        public array $groups = [],
        public array $permissions = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = ['name' => $this->name];
        if ($this->description !== '') {
            $body['description'] = $this->description;
        }
        if ($this->groups !== []) {
            $body['groups'] = $this->groups;
        }
        if ($this->permissions !== []) {
            $body['permissions'] = $this->permissions;
        }

        return $body;
    }
}
