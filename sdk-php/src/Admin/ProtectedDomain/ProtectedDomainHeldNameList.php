<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** Every company name in use that a protected name covers. */
final readonly class ProtectedDomainHeldNameList
{
    /** @param list<ProtectedDomainHeldName> $heldNames */
    public function __construct(
        public array $heldNames,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(ProtectedDomainHeldName::fromPayload(...), Fields::objects($payload, 'heldNames')),
        );
    }
}
