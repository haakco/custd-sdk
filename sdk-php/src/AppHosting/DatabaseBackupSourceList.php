<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The app's discovered database backup captures and the state of their catalogue. */
final readonly class DatabaseBackupSourceList
{
    /** @param list<DatabaseBackupSource> $sources */
    public function __construct(
        public string $status,
        public array $sources = [],
        public ?string $failureReason = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'status'),
            array_map(DatabaseBackupSource::fromPayload(...), Fields::optionalObjects($payload, 'sources') ?? []),
            Fields::optionalString($payload, 'failureReason'),
        );
    }
}
