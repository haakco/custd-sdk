<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Selects one repository of a connected installation. */
final readonly class GitHubRepositoryRequest
{
    public function __construct(
        public int $installationId,
        public int $repositoryId,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['installationId' => $this->installationId, 'repositoryId' => $this->repositoryId];
    }
}
