<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppRealtimeGrant is an opaque listen-only token handed to a client.
 */
final readonly class AppRealtimeGrant
{
    public function __construct(
        public string $token,
        public string $expiresAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'token'),
            Fields::string($payload, 'expiresAt'),
        );
    }
}
