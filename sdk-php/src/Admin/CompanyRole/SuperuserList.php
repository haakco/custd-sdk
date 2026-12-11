<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyRole;

use HaakCo\Custd\Fields;

/** SuperuserList lists every current superuser. */
final readonly class SuperuserList
{
    /**
     * @param list<Superuser> $superusers
     */
    public function __construct(
        public array $superusers,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(Superuser::fromPayload(...), Fields::objects($payload, 'superusers')),
        );
    }
}
