<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What WorkflowRevision offers beside its fields. */
trait WorkflowRevisionHelpers
{
    /** step returns one compiled step by key. */
    public function step(string $stepKey): ?StepDefinition
    {
        foreach ($this->steps as $step) {
            if ($step->stepKey === $stepKey) {
                return $step;
            }
        }
        return null;
    }
}
