<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Hosting scoped PITR restore receipt for a single organisation database. */
final readonly class ScopedDatabaseRestore
{
    public function __construct(
        public string $uuid,
        public string $databaseUuid,
        public string $status,
        public string $phase,
        public string $requestedAt,
        public ?string $failureReason = null,
        public ?string $completedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'databaseUuid'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'phase'),
            Fields::string($payload, 'requestedAt'),
            Fields::optionalString($payload, 'failureReason'),
            Fields::optionalString($payload, 'completedAt'),
        );
    }
}
