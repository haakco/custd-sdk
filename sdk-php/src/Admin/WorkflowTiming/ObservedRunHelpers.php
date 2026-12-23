<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What ObservedRun offers beside its fields. */
trait ObservedRunHelpers
{
    /**
     * projectionBehind reports whether observed facts are not folded into the
     * projection yet, which makes any duration read for the run not yet
     * trustworthy.
     */
    public function projectionBehind(): bool
    {
        return $this->projectionStatus->pendingFacts > 0;
    }

    /** attempt returns one projected step attempt. */
    public function attempt(string $stepKey, int $attempt = 1): ?AttemptProjection
    {
        foreach ($this->attempts as $projection) {
            if ($projection->stepKey === $stepKey && $projection->attempt === $attempt) {
                return $projection;
            }
        }
        return null;
    }
}
