<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/**
 * The state, code and installation_id GitHub's redirect gave the callback page. An authorize redirect carries no
 * installation_id: Custd then links every installation the user can see.
 */
final readonly class GitHubCallbackRequest
{
    public function __construct(
        public string $state,
        public string $code,
        public ?int $installationId = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = ['state' => $this->state, 'code' => $this->code];
        if ($this->installationId !== null) {
            $body['installationId'] = $this->installationId;
        }

        return $body;
    }
}
