<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

/** Request payload to connect an application environment to a support desk. */
final readonly class ConnectEnvironmentRequest
{
    public function __construct(
        public ?string $appName = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $out = [];
        if ($this->appName !== null && $this->appName !== '') {
            $out['appName'] = $this->appName;
        }

        return $out;
    }
}
