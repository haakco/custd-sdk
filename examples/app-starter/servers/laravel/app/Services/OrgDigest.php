<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Aggregated task counts for one organisation used by the daily digest.
 */
final readonly class OrgDigest
{
    public function __construct(
        public string $organisationId,
        public int $openCount,
        public int $completedCount,
        public int $totalCount,
    ) {
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'organisationId' => $this->organisationId,
            'openCount' => $this->openCount,
            'completedCount' => $this->completedCount,
            'totalCount' => $this->totalCount,
        ];
    }
}
