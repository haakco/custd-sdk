<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The Custd GitHub App install URL to open in a browser, and when it expires. */
final readonly class GitHubConnect
{
    public function __construct(
        public string $installUrl,
        public string $expiresAt,
        public ?string $authorizeUrl = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'installUrl'),
            Fields::string($payload, 'expiresAt'),
            Fields::optionalString($payload, 'authorizeUrl'),
        );
    }
}
