<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

/** What MobileErrorKeyRotateRequest offers beside its fields. */
trait MobileErrorKeyRotateRequestHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        if ($this->overlapHours !== null && ($this->overlapHours < 0 || $this->overlapHours > 168)) {
            throw new \InvalidArgumentException('overlapHours must be between 0 and 168');
        }
    }
}
