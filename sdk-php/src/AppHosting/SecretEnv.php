<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One secret environment value, by name only. Its value is written with Client::setSecret. */
final readonly class SecretEnv
{
    public function __construct(public string $name)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'name'));
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['name' => $this->name];
    }
}
