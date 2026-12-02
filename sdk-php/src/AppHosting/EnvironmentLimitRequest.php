<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** A platform operator's new limit for a company, 0 to 100. */
final readonly class EnvironmentLimitRequest
{
    public function __construct(public int $limit)
    {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['limit' => $this->limit];
    }
}
