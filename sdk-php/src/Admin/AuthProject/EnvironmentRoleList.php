<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** EnvironmentRoleList is the application roles one environment holds. */
final readonly class EnvironmentRoleList
{
    /** @param list<EnvironmentRole> $roles */
    public function __construct(
        public string $projectId,
        public string $environmentId,
        public array $roles,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $payload = Fields::jsonObject($payload, 'auth-project roles');

        return new self(
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            array_map(EnvironmentRole::fromPayload(...), Fields::objects($payload, 'roles')),
        );
    }
}
