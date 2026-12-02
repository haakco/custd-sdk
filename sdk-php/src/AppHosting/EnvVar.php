<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One public (non-secret) environment value. */
final readonly class EnvVar
{
    public function __construct(
        public string $name,
        public string $value,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'name'), Fields::string($payload, 'value'));
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['name' => $this->name, 'value' => $this->value];
    }
}
