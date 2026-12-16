<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One organisation's dedicated PostgreSQL database in a 1B-b app. */
final readonly class OrgDatabase
{
    public function __construct(
        public string $companyUuid,
        public string $projectEnvironmentUuid,
        public string $organisationUuid,
        public string $databaseKey,
        public ?string $hostingDatabaseUuid,
        public string $state,
        public bool $readyForTraffic,
        public string $currentRelease,
        public string $targetRelease,
        public ?string $lastMigrationRunName,
        public ?int $lastMigrationExitCode,
        public ?string $failureReason,
        public ?string $retiredAt,
        public ?string $dropAfter,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companyUuid'),
            Fields::string($payload, 'projectEnvironmentUuid'),
            Fields::string($payload, 'organisationUuid'),
            Fields::string($payload, 'databaseKey'),
            Fields::optionalString($payload, 'hostingDatabaseUuid'),
            Fields::string($payload, 'state'),
            Fields::boolean($payload, 'readyForTraffic'),
            Fields::optionalString($payload, 'currentRelease') ?? '',
            Fields::optionalString($payload, 'targetRelease') ?? '',
            Fields::optionalString($payload, 'lastMigrationRunName'),
            Fields::optionalInteger($payload, 'lastMigrationExitCode'),
            Fields::optionalString($payload, 'failureReason'),
            Fields::optionalString($payload, 'retiredAt'),
            Fields::optionalString($payload, 'dropAfter'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
