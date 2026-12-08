<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One DNS record to add. purpose is ownership or routing. */
final readonly class DomainRecord
{
    public function __construct(public string $purpose, public string $type, public string $name, public string $value)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'purpose'),
            Fields::string($payload, 'type'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'value'),
        );
    }
}
