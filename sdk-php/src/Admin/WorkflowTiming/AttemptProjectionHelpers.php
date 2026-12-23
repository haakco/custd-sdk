<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What AttemptProjection offers beside its fields. */
trait AttemptProjectionHelpers
{
    public function isOpen(): bool
    {
        return $this->finishedAt === null;
    }
}
