<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to update a customer user's last-read sequence on a ticket. */
final readonly class MarkReadRequest
{
    public function __construct(
        public string $accountId,
        public string $userId,
        public int $lastReadSequence,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'accountId' => $this->accountId,
            'userId' => $this->userId,
            'lastReadSequence' => $this->lastReadSequence,
        ];
    }
}
