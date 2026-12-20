<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Request payload to look up active files by idempotency keys (max 500 per call). */
final readonly class LookupIdempotencyKeysRequest
{
    /**
     * @param list<string> $keys
     */
    public function __construct(
        public array $keys,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'keys' => $this->keys,
        ];
    }
}
