<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Cursor-paginated list of public support tickets for one account. */
final readonly class ListTicketsResponse
{
    /** @param list<PublicTicketSummary> $items */
    public function __construct(
        public array $items,
        public int $totalCount,
        public ?string $nextCursor = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(PublicTicketSummary::fromPayload(...), Fields::objects($payload, 'items')),
            Fields::integer($payload, 'totalCount'),
            Fields::optionalString($payload, 'nextCursor'),
        );
    }
}
