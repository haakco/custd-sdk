<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Cursor-paginated company-wide staff Inbox queue response. */
final readonly class ListQueueResponse
{
    /** @param list<StaffQueueItem> $items */
    public function __construct(
        public array $items,
        public int $totalCount,
        public ?string $nextCursor = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(StaffQueueItem::fromPayload(...), Fields::objects($payload, 'items')),
            Fields::integer($payload, 'totalCount'),
            Fields::optionalString($payload, 'nextCursor'),
        );
    }
}
