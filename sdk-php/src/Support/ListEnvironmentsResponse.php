<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** List of environments connected to a support desk. */
final readonly class ListEnvironmentsResponse
{
    /** @param list<DeskEnvironment> $items */
    public function __construct(
        public array $items,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(DeskEnvironment::fromPayload(...), Fields::optionalObjects($payload, 'items') ?? []),
        );
    }
}
