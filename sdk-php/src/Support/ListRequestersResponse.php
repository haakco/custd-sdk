<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Search results for support desk requesters. */
final readonly class ListRequestersResponse
{
    /** @param list<RequesterSummary> $items */
    public function __construct(
        public array $items,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(RequesterSummary::fromPayload(...), Fields::optionalObjects($payload, 'items') ?? []),
        );
    }
}
