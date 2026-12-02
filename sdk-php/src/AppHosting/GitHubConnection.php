<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The company's GitHub installations and the repositories each showed. configured says Custd's GitHub App is set up. */
final readonly class GitHubConnection
{
    /** @param list<GitHubInstallation> $installations */
    public function __construct(
        public array $installations,
        public bool $configured,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(GitHubInstallation::fromPayload(...), Fields::optionalObjects($payload, 'installations') ?? []),
            Fields::boolean($payload, 'configured'),
        );
    }
}
