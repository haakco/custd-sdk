<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What Evaluation offers beside its fields. */
trait EvaluationHelpers
{
    /** isAvailable reports whether an evaluation artifact was attributed to a version. */
    public function isAvailable(): bool
    {
        return $this->artifact !== null;
    }
}
