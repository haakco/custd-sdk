<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One repository the installer and the installation can both access. */
final readonly class GitHubRepository
{
    public function __construct(
        public int $id,
        public string $fullName,
        public string $defaultBranch,
        public bool $private,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'id'),
            Fields::string($payload, 'fullName'),
            Fields::string($payload, 'defaultBranch'),
            Fields::boolean($payload, 'private'),
        );
    }
}
