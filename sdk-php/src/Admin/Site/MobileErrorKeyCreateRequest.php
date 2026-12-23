<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

/** Request to mint a new write-only public mobile error key for a Site. */
final readonly class MobileErrorKeyCreateRequest
{
    public function __construct(
        public ?string $name = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return $this->name === null ? [] : ['name' => $this->name];
    }
}
