<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Audit;

/** What AuditEvent offers beside its fields. */
trait AuditEventHelpers
{
    /** Refuses an event whose id is not a UUID. */
    private function assertValid(): void
    {
        if (preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $this->eventId) !== 1) {
            throw new \UnexpectedValueException('custd: audit event response eventId must be a UUID');
        }
    }
}
