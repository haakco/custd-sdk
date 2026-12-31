<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/** Asks for the same step again, for work done in batches or a result that is not ready. */
final readonly class StepRepeat
{
    /**
     * @param mixed $position Any JSON up to 4 KB. The next call receives it. Without one, the position before it stays.
     * @param int $afterSeconds Wait this long first, at most a day.
     */
    public function __construct(
        public mixed $position = null,
        public int $afterSeconds = 0,
    ) {
    }
}
