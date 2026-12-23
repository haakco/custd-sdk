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
}
