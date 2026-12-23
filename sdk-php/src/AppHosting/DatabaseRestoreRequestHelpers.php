<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** What DatabaseRestoreRequest offers beside its fields. */
trait DatabaseRestoreRequestHelpers
{
    /** Refuses blank values, before a request is sent. */
    private function assertValid(): void
    {
        if (trim($this->exportId) === '') {
            throw new \InvalidArgumentException('custd: app hosting database restore needs an export id');
        }
    }
}
