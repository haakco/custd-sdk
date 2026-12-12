<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

use HaakCo\Custd\Fields;

/** CompanyRoleDeleteResult reports a removed role and how many members it was taken from. */
final readonly class CompanyRoleDeleteResult
{
    public function __construct(
        public string $slug,
        public int $unassignedMembers,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'slug'),
            Fields::integer($payload, 'unassignedMembers'),
        );
    }
}
