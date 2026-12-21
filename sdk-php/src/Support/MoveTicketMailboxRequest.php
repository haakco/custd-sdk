<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to move a ticket into a different mailbox on the same desk. */
final readonly class MoveTicketMailboxRequest
{
    public function __construct(
        public string $mailboxUuid,
    ) {
    }

    /** @return array{mailboxUuid: string} */
    public function serialise(): array
    {
        return ['mailboxUuid' => $this->mailboxUuid];
    }
}
