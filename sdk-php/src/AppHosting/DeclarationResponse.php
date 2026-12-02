<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The recorded declaration revision. An identical declaration returns the existing revision. */
final readonly class DeclarationResponse
{
    public function __construct(
        public Declaration $declaration,
        public int $revision,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Declaration::fromPayload(Fields::object($payload, 'declaration')),
            Fields::integer($payload, 'revision'),
        );
    }
}
