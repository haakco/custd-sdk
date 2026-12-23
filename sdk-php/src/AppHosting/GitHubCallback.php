<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The verified installation and the repositories the company may select. */
final readonly class GitHubCallback
{
    /**
     * @param list<GitHubRepository> $repositories
     * @param list<GitHubCallbackInstallation> $installations
     */
    public function __construct(
        public string $accountLogin,
        public int $installationId,
        public array $repositories,
        public array $installations = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'accountLogin'),
            Fields::integer($payload, 'installationId'),
            array_map(GitHubRepository::fromPayload(...), Fields::optionalObjects($payload, 'repositories') ?? []),
            array_map(GitHubCallbackInstallation::fromPayload(...), Fields::optionalObjects($payload, 'installations') ?? []),
        );
    }
}
