<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What Expectation offers beside its fields. */
trait ExpectationHelpers
{
    /** isSupported reports whether the expectation is backed by enough comparable history. */
    public function isSupported(): bool
    {
        return $this->state === 'ready';
    }

    /**
     * hasRange reports whether the engine produced an interval. A caller must not
     * render a range it invented.
     */
    public function hasRange(): bool
    {
        return $this->conservativeLowMs !== null && $this->conservativeHighMs !== null;
    }
}
