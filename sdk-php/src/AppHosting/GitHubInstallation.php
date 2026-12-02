<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One Custd GitHub App installation of the company. status is active, suspended or removed. */
final readonly class GitHubInstallation
{
    /** @param list<GitHubShownRepository> $repositories */
    public function __construct(
        public string $status,
        public string $accountLogin,
        public array $repositories,
        public int $installationId,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'status'),
            Fields::string($payload, 'accountLogin'),
            array_map(GitHubShownRepository::fromPayload(...), Fields::optionalObjects($payload, 'repositories') ?? []),
            Fields::integer($payload, 'installationId'),
        );
    }
}
