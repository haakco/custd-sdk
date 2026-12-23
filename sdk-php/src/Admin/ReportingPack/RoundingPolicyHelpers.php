<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ReportingPack;

/** What RoundingPolicy offers beside its fields. */
trait RoundingPolicyHelpers
{
    /** The closed rounding modes. */
    public const MODES = ['half_up', 'half_even', 'down', 'up'];

    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if (!in_array($this->mode, self::MODES, true)) {
            throw new \InvalidArgumentException(
                'custd: rounding policy mode must be one of ' . implode(', ', self::MODES)
            );
        }
    }
}
