<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Public requester record representing one ticket participant. */
final readonly class Requester
{
    public function __construct(
        public string $requesterUuid,
        public string $name,
        public string $createdAt,
        public ?string $userId = null,
        public ?string $email = null,
        public bool $emailVerified = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'requesterUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'userId'),
            Fields::optionalString($payload, 'email'),
            Fields::optionalBoolean($payload, 'emailVerified') ?? false,
        );
    }
}
