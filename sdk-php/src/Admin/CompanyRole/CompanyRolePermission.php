<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

use HaakCo\Custd\Fields;

/** CompanyRolePermission is one catalogue permission a company role may hold. */
final readonly class CompanyRolePermission
{
    public function __construct(
        public string $name,
        public string $group,
        public string $description,
        public bool $dangerous,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'group'),
            Fields::string($payload, 'description'),
            Fields::boolean($payload, 'dangerous'),
        );
    }
}
