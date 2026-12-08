<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** The domain to add, and whether it serves the app's pages or its server: target is pages or server. */
final readonly class DomainRequest
{
    public function __construct(public string $hostname, public string $target)
    {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['hostname' => $this->hostname, 'target' => $this->target];
    }
}
