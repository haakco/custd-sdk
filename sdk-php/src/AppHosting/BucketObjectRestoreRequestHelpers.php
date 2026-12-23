<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** What BucketObjectRestoreRequest offers beside its fields. */
trait BucketObjectRestoreRequestHelpers
{
    /** Refuses blank values, before a request is sent. */
    private function assertValid(): void
    {
        if (trim($this->key) === '') {
            throw new \InvalidArgumentException('custd: app hosting bucket object restore needs a key');
        }
        if (trim($this->versionId) === '') {
            throw new \InvalidArgumentException('custd: app hosting bucket object restore needs a version id');
        }
    }
}
