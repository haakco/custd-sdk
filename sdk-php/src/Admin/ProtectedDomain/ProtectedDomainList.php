<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** One page of protected names, sorted by name; `total` counts every match. */
final readonly class ProtectedDomainList
{
    /** @param list<ProtectedDomain> $protectedDomains */
    public function __construct(
        public array $protectedDomains,
        public int $total,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(ProtectedDomain::fromPayload(...), Fields::objects($payload, 'protectedDomains')),
            Fields::integer($payload, 'total'),
        );
    }
}
