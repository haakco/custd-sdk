<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/** How far a step got. Leave $total out while you do not know it. */
final readonly class StepProgress
{
    public function __construct(
        public int $done,
        public ?int $total = null,
        public ?string $message = null,
    ) {
    }
}
