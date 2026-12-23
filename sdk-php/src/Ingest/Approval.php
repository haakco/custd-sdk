<?php

declare(strict_types=1);

namespace HaakCo\Custd\Ingest;

use HaakCo\Custd\Fields;

/** Who approved a cleanup job, and until when. */
final readonly class Approval
{
    public function __construct(
        public string $identity,
        public string $expiresAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'identity'),
            Fields::string($payload, 'expiresAt'),
        );
    }
}
