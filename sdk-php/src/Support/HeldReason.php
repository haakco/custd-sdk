<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Held emails that share one reason, such as rate_limited or daily_cap. */
final readonly class HeldReason
{
    public function __construct(
        public string $reason,
        public int $count,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'reason'),
            Fields::integer($payload, 'count'),
        );
    }
}
