<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Lets a page hear that the company's tickets changed. It carries no ticket content. */
final readonly class QueueLiveGrant
{
    public function __construct(
        public string $channel,
        public string $token,
        public string $expiresAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'channel'),
            Fields::string($payload, 'token'),
            Fields::string($payload, 'expiresAt'),
        );
    }
}
