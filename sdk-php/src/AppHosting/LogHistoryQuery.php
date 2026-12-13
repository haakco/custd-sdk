<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Window and entry cap for retained server container log history. */
final readonly class LogHistoryQuery
{
    public function __construct(
        public ?string $start = null,
        public ?string $end = null,
        public ?int $limit = null,
    ) {
    }

    /** @return array<string, string|int|null> */
    public function parameters(): array
    {
        return [
            'start' => $this->start !== null && trim($this->start) !== '' ? trim($this->start) : null,
            'end' => $this->end !== null && trim($this->end) !== '' ? trim($this->end) : null,
            'limit' => $this->limit !== null && $this->limit > 0 ? $this->limit : null,
        ];
    }
}
