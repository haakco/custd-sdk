<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

final readonly class ReleaseCommitSummary
{
    public function __construct(
        public string $commitSha,
        public string $releaseName,
        public string $repository,
        public string $updatedAt,
        public ?string $activeUntil = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'commitSha'),
            Fields::string($payload, 'releaseName'),
            Fields::string($payload, 'repository'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'activeUntil'),
        );
    }
}
