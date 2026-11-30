<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** Who wrote a placed message. displayName is "You" for the owner, then the person's or best recorded name. */
final readonly class AppMessageAuthor
{
    public function __construct(
        public string $actorUuid,
        public ?string $personUuid,
        public string $displayName,
        public bool $self,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'actorUuid'),
            Fields::optionalString($payload, 'personUuid'),
            Fields::string($payload, 'displayName'),
            Fields::boolean($payload, 'self'),
        );
    }
}
