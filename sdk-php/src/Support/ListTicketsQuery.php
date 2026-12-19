<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Filter parameters for listing one account's support tickets. */
final readonly class ListTicketsQuery
{
    public function __construct(
        public string $accountId,
        public ?string $userId = null,
        public ?string $status = null,
        public ?int $limit = null,
        public ?string $cursor = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function toQuery(): array
    {
        return [
            'accountId' => $this->accountId,
            'userId' => $this->userId,
            'status' => $this->status,
            'limit' => $this->limit,
            'cursor' => $this->cursor,
        ];
    }
}
