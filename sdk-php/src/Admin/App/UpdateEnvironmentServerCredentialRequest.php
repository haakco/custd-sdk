<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/** Replaces the selected services and scopes on an app or environment server credential. */
final readonly class UpdateEnvironmentServerCredentialRequest
{
    /** @param list<string> $services */
    public function __construct(
        public array $services,
        public bool $allowSupportErase = false,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $out = ['services' => $this->services];
        if ($this->allowSupportErase) {
            $out['allowSupportErase'] = true;
        }

        return $out;
    }
}
