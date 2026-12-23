<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\TimePlan;

/** What ThresholdCue offers beside its fields. */
trait ThresholdCueHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if (!in_array($this->severity, ["info", "warning", "critical"], true)) {
            throw new \InvalidArgumentException("custd: time-plan threshold cue severity is invalid");
        }
        if (($this->remainingFractionBps === null) === ($this->remainingMs === null)) {
            throw new \InvalidArgumentException("custd: time-plan threshold cue must have one remaining threshold");
        }
        if ($this->remainingFractionBps !== null && ($this->remainingFractionBps < 0 || $this->remainingFractionBps > 10000)) {
            throw new \InvalidArgumentException("custd: time-plan remainingFractionBps is out of range");
        }
        if ($this->remainingMs !== null && ($this->remainingMs < 0 || $this->remainingMs > 2419200000)) {
            throw new \InvalidArgumentException("custd: time-plan remainingMs is out of range");
        }
    }
}
