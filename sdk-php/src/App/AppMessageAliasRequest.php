<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Two addresses on one source account that name the same correspondent or chat. */
final readonly class AppMessageAliasRequest
{
    public function __construct(
        public AppMessageSource $source,
        public string $address,
        public string $alias,
        public ?int $sourceGeneration = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['source' => $this->source->value, 'address' => $this->address, 'alias' => $this->alias];
        if ($this->sourceGeneration !== null) {
            $payload['sourceGeneration'] = $this->sourceGeneration;
        }

        return $payload;
    }
}
