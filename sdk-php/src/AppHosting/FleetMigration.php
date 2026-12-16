<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Tracked release migration executed across active organisation databases. */
final readonly class FleetMigration
{
    /** @param list<FleetMigrationTarget> $targets */
    public function __construct(
        public string $migrationUuid,
        public string $companyUuid,
        public string $projectEnvironmentUuid,
        public string $releaseVersion,
        public string $state,
        public int $totalCount,
        public int $completedCount,
        public int $failedCount,
        public string $startedAt,
        public ?string $completedAt,
        public string $updatedAt,
        public array $targets,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $targets = [];
        foreach (Fields::optionalObjects($payload, 'targets') ?? [] as $item) {
            $targets[] = FleetMigrationTarget::fromPayload($item);
        }

        return new self(
            Fields::string($payload, 'migrationUuid'),
            Fields::string($payload, 'companyUuid'),
            Fields::string($payload, 'projectEnvironmentUuid'),
            Fields::string($payload, 'releaseVersion'),
            Fields::string($payload, 'state'),
            Fields::integer($payload, 'totalCount'),
            Fields::integer($payload, 'completedCount'),
            Fields::integer($payload, 'failedCount'),
            Fields::string($payload, 'startedAt'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::string($payload, 'updatedAt'),
            $targets,
        );
    }
}
