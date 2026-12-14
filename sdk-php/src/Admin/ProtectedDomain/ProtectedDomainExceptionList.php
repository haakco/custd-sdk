<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

use HaakCo\Custd\Fields;

/** One page of exceptions; `total` counts every match. */
final readonly class ProtectedDomainExceptionList
{
    /** @param list<ProtectedDomainException> $exceptions */
    public function __construct(
        public array $exceptions,
        public int $total,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(ProtectedDomainException::fromPayload(...), Fields::objects($payload, 'exceptions')),
            Fields::integer($payload, 'total'),
        );
    }
}
