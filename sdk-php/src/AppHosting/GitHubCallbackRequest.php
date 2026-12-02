<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** The state, code and installation_id GitHub's redirect gave the callback page. */
final readonly class GitHubCallbackRequest
{
    public function __construct(
        public string $state,
        public string $code,
        public int $installationId,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['state' => $this->state, 'code' => $this->code, 'installationId' => $this->installationId];
    }
}
