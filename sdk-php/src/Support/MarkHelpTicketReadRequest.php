<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** The last message sequence the signed-in user has read. */
final readonly class MarkHelpTicketReadRequest
{
    public function __construct(
        public int $lastReadSequence,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'lastReadSequence' => $this->lastReadSequence,
        ];
    }
}
