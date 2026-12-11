<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

use HaakCo\Custd\Fields;

/**
 * CompanyRole is one role a company can assign. Permissions is exactly what the role grants; updatedAt is null for
 * built-in roles.
 */
final readonly class CompanyRole
{
    /**
     * @param list<string> $permissions
     */
    public function __construct(
        public string $slug,
        public string $name,
        public string $description,
        public bool $builtIn,
        public array $permissions,
        public ?string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'slug'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'description'),
            Fields::boolean($payload, 'builtIn'),
            Fields::strings($payload, 'permissions'),
            Fields::optionalString($payload, 'updatedAt'),
        );
    }
}
