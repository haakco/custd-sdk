<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** EnvironmentPermission is one permission an environment defines for its application. */
final readonly class EnvironmentPermission
{
    public function __construct(
        public string $id,
        public string $environmentId,
        public string $slug,
        public string $name,
        public string $permissionGroup,
        public string $description,
        public string $createdAt,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $payload = Fields::jsonObject($payload, 'auth-project permission');

        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'slug'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'permissionGroup'),
            Fields::string($payload, 'description'),
            Fields::string($payload, 'createdAt'),
        );
    }
}
