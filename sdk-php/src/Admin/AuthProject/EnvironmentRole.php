<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** EnvironmentRole is one application role; organisationId is set only on an organisation's custom role. */
final readonly class EnvironmentRole
{
    /** @param list<string> $permissions */
    public function __construct(
        public string $id,
        public string $environmentId,
        public string $slug,
        public string $name,
        public bool $isSystem,
        public array $permissions,
        public string $createdAt,
        public ?string $organisationId = null,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $payload = Fields::jsonObject($payload, 'auth-project role');

        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'slug'),
            Fields::string($payload, 'name'),
            Fields::boolean($payload, 'isSystem'),
            Fields::strings($payload, 'permissions'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'organisationId'),
        );
    }
}
