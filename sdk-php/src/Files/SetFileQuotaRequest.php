<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Request payload to set an organisation's file quota within package bounds. */
final readonly class SetFileQuotaRequest
{
    public function __construct(
        public int $maxBytes,
        public int $maxFiles,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'maxBytes' => $this->maxBytes,
            'maxFiles' => $this->maxFiles,
        ];
    }
}
