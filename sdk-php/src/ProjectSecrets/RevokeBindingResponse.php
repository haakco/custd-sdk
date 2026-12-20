<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Fields;

/** Confirmation response when revoking a secret consumer binding. */
final readonly class RevokeBindingResponse
{
    public function __construct(
        public bool $revoked,
        public string $bindingId,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'revoked'),
            Fields::string($payload, 'bindingId'),
        );
    }
}
