<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One installation a GitHub callback linked, with the repositories the company may select from it. */
final readonly class GitHubCallbackInstallation
{
    /** @param list<GitHubRepository> $repositories */
    public function __construct(
        public string $accountLogin,
        public int $installationId,
        public array $repositories = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'accountLogin'),
            Fields::integer($payload, 'installationId'),
            array_map(GitHubRepository::fromPayload(...), Fields::optionalObjects($payload, 'repositories') ?? []),
        );
    }
}
