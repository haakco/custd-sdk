<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to take a waiting ticket out of sight until an ISO 8601 time in the next year. */
final readonly class SnoozeTicketRequest
{
    public function __construct(
        public string $until,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['until' => $this->until];
    }
}
