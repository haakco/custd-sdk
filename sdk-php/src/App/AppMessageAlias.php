<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** Two addresses on one source account that name the same correspondent or chat. */
final readonly class AppMessageAlias
{
    public function __construct(
        public string $address,
        public string $alias,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return ['address' => $this->address, 'alias' => $this->alias];
    }
}
