<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to mark a ticket `urgent` or `normal`. */
final readonly class SetTicketPriorityRequest
{
    public function __construct(
        public string $priority,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['priority' => $this->priority];
    }
}
