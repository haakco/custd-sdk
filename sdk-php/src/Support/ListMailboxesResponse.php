<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** List of live mailboxes on a desk. */
final readonly class ListMailboxesResponse
{
    /** @param list<Mailbox> $items */
    public function __construct(
        public array $items,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(Mailbox::fromPayload(...), Fields::objects($payload, 'items')),
        );
    }
}
