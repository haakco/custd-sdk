<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** EnvironmentRoleCreateRequest defines a role for the whole environment, or for one organisation when organisationId is set. */
final readonly class EnvironmentRoleCreateRequest
{
    /** @param list<string> $permissions */
    public function __construct(
        public string $slug,
        public string $name,
        public array $permissions,
        public ?string $organisationId = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        $body = [
            'slug' => $this->slug,
            'name' => $this->name,
            'permissions' => $this->permissions,
        ];
        if ($this->organisationId !== null) {
            $body['organisationId'] = $this->organisationId;
        }

        return $body;
    }
}
