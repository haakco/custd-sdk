<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** EnvironmentPermissionList is the permissions one environment defines. */
final readonly class EnvironmentPermissionList
{
    /** @param list<EnvironmentPermission> $permissions */
    public function __construct(
        public string $projectId,
        public string $environmentId,
        public array $permissions,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $payload = Fields::jsonObject($payload, 'auth-project permissions');

        return new self(
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            array_map(EnvironmentPermission::fromPayload(...), Fields::objects($payload, 'permissions')),
        );
    }
}
