<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload that names the ticket to keep, which must belong to the same customer. */
final readonly class MergeTicketRequest
{
    public function __construct(
        public string $intoTicketUuid,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['intoTicketUuid' => $this->intoTicketUuid];
    }
}
