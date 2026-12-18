<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Matched active files returned by idempotency key lookup. */
final readonly class LookupIdempotencyKeysResponse
{
    /**
     * @param list<IdempotencyFileMatch> $matches
     */
    public function __construct(
        public array $matches,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $matches = [];
        foreach (Fields::objects($payload, 'matches') as $row) {
            $matches[] = IdempotencyFileMatch::fromPayload($row);
        }

        return new self($matches);
    }
}
