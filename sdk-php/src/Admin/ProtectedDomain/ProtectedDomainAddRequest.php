<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** A name staff protect, and why. */
final readonly class ProtectedDomainAddRequest
{
    public function __construct(
        public string $name,
        public string $reason,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return [
            'name' => $this->name,
            'reason' => $this->reason,
        ];
    }
}
