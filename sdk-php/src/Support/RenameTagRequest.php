<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to give a tag another name on every ticket that has it. */
final readonly class RenameTagRequest
{
    public function __construct(
        public string $name,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['name' => $this->name];
    }
}
