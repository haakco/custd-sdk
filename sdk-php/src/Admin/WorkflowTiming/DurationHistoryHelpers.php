<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\WorkflowTiming;

/** What DurationHistory offers beside its fields. */
trait DurationHistoryHelpers
{
    /** contribution returns one step's share of the active time. */
    public function contribution(string $stepKey): ?ContributionEntry
    {
        foreach ($this->contributions as $entry) {
            if ($entry->stepKey === $stepKey) {
                return $entry;
            }
        }
        return null;
    }
}
