<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One organisation's target state inside a fleet migration. */
final readonly class FleetMigrationTarget
{
    public function __construct(
        public string $migrationUuid,
        public string $organisationUuid,
        public string $databaseKey,
        public string $state,
        public ?string $hostingRunName,
        public ?int $exitCode,
        public ?string $failureReason,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'migrationUuid'),
            Fields::string($payload, 'organisationUuid'),
            Fields::string($payload, 'databaseKey'),
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'hostingRunName'),
            Fields::optionalInteger($payload, 'exitCode'),
            Fields::optionalString($payload, 'failureReason'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
