<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Identifies a client's customer account in Support Desk requests. */
final readonly class AccountRef
{
    public function __construct(
        public string $id,
        public ?string $name = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['id' => $this->id];
        if ($this->name !== null && $this->name !== '') {
            $out['name'] = $this->name;
        }

        return $out;
    }
}
