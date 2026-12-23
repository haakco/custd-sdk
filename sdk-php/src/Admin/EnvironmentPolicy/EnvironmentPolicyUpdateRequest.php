<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\EnvironmentPolicy;

final readonly class EnvironmentPolicyUpdateRequest
{
    public function __construct(
        public bool $autoCreateEnvironments,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return ['autoCreateEnvironments' => $this->autoCreateEnvironments];
    }
}
