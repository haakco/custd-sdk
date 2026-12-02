<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The environment's selected repository. status is active, suspended or removed. */
final readonly class GitHubRepositorySelection
{
    public function __construct(
        public string $repositorySelectionUuid,
        public string $repositoryFullName,
        public string $status,
        public int $installationId,
        public int $repositoryId,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'repositorySelectionUuid'),
            Fields::string($payload, 'repositoryFullName'),
            Fields::string($payload, 'status'),
            Fields::integer($payload, 'installationId'),
            Fields::integer($payload, 'repositoryId'),
        );
    }
}
