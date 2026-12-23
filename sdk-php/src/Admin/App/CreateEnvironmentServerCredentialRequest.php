<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/** Selects which Custd services a new app or environment server credential may reach. */
final readonly class CreateEnvironmentServerCredentialRequest
{
    /** @param list<string> $services */
    public function __construct(
        public array $services = [],
        public bool $allowSupportErase = false,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = [];
        if ($this->services !== []) {
            $out['services'] = $this->services;
        }
        if ($this->allowSupportErase) {
            $out['allowSupportErase'] = true;
        }

        return $out;
    }
}
