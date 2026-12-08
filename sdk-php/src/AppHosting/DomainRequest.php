<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** The domain to add to the app. */
final readonly class DomainRequest
{
    public function __construct(public string $hostname)
    {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['hostname' => $this->hostname];
    }
}
