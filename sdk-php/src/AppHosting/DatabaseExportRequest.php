<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Names the backup capture a database export is prepared from. */
final readonly class DatabaseExportRequest
{
    public function __construct(
        public string $sourceId,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['sourceId' => $this->sourceId];
    }
}
