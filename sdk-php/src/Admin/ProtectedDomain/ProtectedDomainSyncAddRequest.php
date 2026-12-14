<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ProtectedDomain;

/** `staffReference` is the product's own opaque staff identifier, never an email address. */
final readonly class ProtectedDomainSyncAddRequest
{
    public function __construct(
        public string $name,
        public string $reason,
        public string $staffReference,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return [
            'name' => $this->name,
            'reason' => $this->reason,
            'staffReference' => $this->staffReference,
        ];
    }
}
