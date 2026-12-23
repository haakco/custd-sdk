<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What WorkflowDeclaration offers beside its fields. */
trait WorkflowDeclarationHelpers
{
    public function withStep(StepDeclaration $step): self
    {
        return new self(
            $this->workflowKey,
            $this->name,
            $this->description,
            $this->allowOverlap,
            $this->dimensions,
            [...$this->steps, $step],
            $this->retired,
            $this->predictionVersionUuid,
        );
    }
}
