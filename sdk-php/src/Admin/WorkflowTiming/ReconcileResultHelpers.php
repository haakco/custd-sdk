<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What ReconcileResult offers beside its fields. */
trait ReconcileResultHelpers
{
    /** wasNoOp reports whether the declaration matched the stored shape exactly. */
    public function wasNoOp(): bool
    {
        return !$this->created && !$this->revisionChanged;
    }
}
