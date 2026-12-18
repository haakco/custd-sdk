<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Request payload to create a signed download grant for a file. */
final readonly class CreateDownloadGrantRequest
{
    public function __construct(
        public string $disposition,
        public int $ttlSeconds,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'disposition' => $this->disposition,
            'ttlSeconds' => $this->ttlSeconds,
        ];
    }
}
