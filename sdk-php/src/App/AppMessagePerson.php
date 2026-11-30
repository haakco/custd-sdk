<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessagePerson
{
    public function __construct(
        public string $personUuid,
        public string $displayName,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'personUuid'),
            Fields::string($payload, 'displayName'),
        );
    }
}
