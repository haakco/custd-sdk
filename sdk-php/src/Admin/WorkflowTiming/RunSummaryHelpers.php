<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What RunSummary offers beside its fields. */
trait RunSummaryHelpers
{
    public function projectionBehind(): bool
    {
        return $this->pendingFacts > 0;
    }
}
