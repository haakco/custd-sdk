<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** EnvironmentPermissionUpsertRequest defines or updates one environment permission; the path names its slug. */
final readonly class EnvironmentPermissionUpsertRequest
{
    public function __construct(
        public string $name,
        public string $permissionGroup,
        public string $description,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'name' => $this->name,
            'permissionGroup' => $this->permissionGroup,
            'description' => $this->description,
        ];
    }
}
