<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Status and phase of one database restore operation. */
final readonly class DatabaseRestore
{
    public function __construct(
        public string $id,
        public string $status,
        public string $phase,
        public bool $isOpen,
        public bool $holdsWriters,
        public ?string $requestedAt = null,
        public ?string $completedAt = null,
        public ?string $failure = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'status'),
            Fields::string($payload, 'phase'),
            Fields::boolean($payload, 'isOpen'),
            Fields::boolean($payload, 'holdsWriters'),
            Fields::optionalString($payload, 'requestedAt'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalString($payload, 'failure'),
        );
    }
}
