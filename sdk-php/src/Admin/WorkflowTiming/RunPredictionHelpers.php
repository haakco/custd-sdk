<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What RunPrediction offers beside its fields. */
trait RunPredictionHelpers
{
    /** step returns the expectation for one declared step key. */
    public function step(string $stepKey): ?Expectation
    {
        foreach ($this->steps as $step) {
            if ($step->stepKey === $stepKey) {
                return $step;
            }
        }
        return null;
    }
}
