<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Custd's Hosting capacity in units and what is left after every live environment's slice; null when unrecorded. */
final readonly class Pool
{
    public function __construct(
        public ?int $units = null,
        public ?PoolBudget $total = null,
        public ?PoolBudget $remaining = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $total = Fields::optionalObject($payload, 'total');
        $remaining = Fields::optionalObject($payload, 'remaining');

        return new self(
            Fields::optionalInteger($payload, 'units'),
            $total === null ? null : PoolBudget::fromPayload($total),
            $remaining === null ? null : PoolBudget::fromPayload($remaining),
        );
    }
}
