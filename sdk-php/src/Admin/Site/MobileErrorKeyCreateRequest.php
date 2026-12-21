<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

/** Request to mint a new write-only public mobile error key for a Site. */
final readonly class MobileErrorKeyCreateRequest
{
    public function __construct(
        public string $name,
    ) {
    }

    /** @return array{name: string} */
    public function serialise(): array
    {
        return ['name' => $this->name];
    }
}
