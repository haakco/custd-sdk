<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\TimePlan;

/** What Definition offers beside its fields. */
trait DefinitionHelpers
{
    /** @param list<ThresholdCue>|null $values */
    private static function validateThresholdCues(?array $values): void
    {
        if ($values === null) {
            return;
        }
        if (count($values) > 16) {
            throw new \InvalidArgumentException("custd: time-plan thresholdCues cannot contain more than 16 values");
        }
        $seen = [];
        foreach ($values as $value) {
            $key = $value->remainingMs !== null
                ? "ms:{$value->remainingMs}"
                : "bps:{$value->remainingFractionBps}";
            if (isset($seen[$key])) {
                throw new \InvalidArgumentException("custd: time-plan thresholdCues must not contain duplicate triggers");
            }
            $seen[$key] = true;
        }
    }

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        self::validateThresholdCues($this->thresholdCues);
    }
}
