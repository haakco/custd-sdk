<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Application environment connected to a support desk. */
final readonly class DeskEnvironment
{
    public function __construct(
        public string $deskUuid,
        public string $environmentUuid,
        public string $appName,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'deskUuid'),
            Fields::string($payload, 'environmentUuid'),
            Fields::string($payload, 'appName'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
