<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** @internal */
trait DesiredStateHelpers
{
    /** Refuses what Custd would refuse, before a request is sent. */
    private function assertValid(): void
    {
        $sources = [null, AuthProjectDisplayNameSource::APPLICATION, AuthProjectDisplayNameSource::HOSTING];
        if (!in_array($this->displayNameSource, $sources, true)) {
            throw new \InvalidArgumentException('custd: desired-state displayNameSource must be application or hosting');
        }
    }
}
