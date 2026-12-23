<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Filters for the signed-in company's help tickets; limit is 1 to 100 (default 50). */
final readonly class HelpTicketListQuery
{
    public function __construct(
        public ?string $status = null,
        public ?int $limit = null,
        public ?string $cursor = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toQuery(): array
    {
        $body = [];
        if ($this->status !== null) {
            $body['status'] = $this->status;
        }
        if ($this->limit !== null) {
            $body['limit'] = $this->limit;
        }
        if ($this->cursor !== null) {
            $body['cursor'] = $this->cursor;
        }

        return $body;
    }
}
