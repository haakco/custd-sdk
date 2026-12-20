<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** List of support desks belonging to the caller's company. */
final readonly class ListDesksResponse
{
    /** @param list<Desk> $items */
    public function __construct(
        public array $items,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(Desk::fromPayload(...), Fields::objects($payload, 'items')),
        );
    }
}
