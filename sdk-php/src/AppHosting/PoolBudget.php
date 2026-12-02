<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** One pool budget. A remaining dimension is negative when more is held than the recorded pool. */
final readonly class PoolBudget
{
    public function __construct(
        public int $cpuRequestMillicores,
        public int $memoryRequestMib,
        public int $storageLimitMib,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'cpuRequestMillicores'),
            Fields::integer($payload, 'memoryRequestMib'),
            Fields::integer($payload, 'storageLimitMib'),
        );
    }
}
