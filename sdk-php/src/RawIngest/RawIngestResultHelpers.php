<?php

declare(strict_types=1);

namespace HaakCo\Custd\RawIngest;

/** What RawIngestResult offers beside its fields. */
trait RawIngestResultHelpers
{
    /** Refuses counts below zero, which say nothing about what was stored. */
    private function assertValid(): void
    {
        if ($this->processed < 0 || $this->failed < 0) {
            throw new \UnexpectedValueException('custd: raw ingest response counts must not be negative');
        }
    }
}
