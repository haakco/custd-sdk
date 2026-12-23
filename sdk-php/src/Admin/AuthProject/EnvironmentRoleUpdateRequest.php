<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** EnvironmentRoleUpdateRequest replaces a role's name and permission set. */
final readonly class EnvironmentRoleUpdateRequest
{
    /** @param list<string> $permissions */
    public function __construct(
        public string $name,
        public array $permissions,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'name' => $this->name,
            'permissions' => $this->permissions,
        ];
    }
}
