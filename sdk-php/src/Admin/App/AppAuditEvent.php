<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppAuditEvent is one finished action the app records. eventId is the app's own UUID for it; sending it again is a
 * duplicate. action and resourceType are lowercase dot-separated names, stored as app.<name>. resourceId is an id,
 * never content or personal data. occurredAt is an RFC 3339 timestamp.
 */
final readonly class AppAuditEvent
{
    /**
     * @param AppAuditOutcome::* $outcome
     */
    public function __construct(
        public string $eventId,
        public string $action,
        public string $resourceType,
        public string $outcome,
        public string $occurredAt,
        public ?string $resourceId = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'eventId' => $this->eventId,
            'action' => $this->action,
            'resourceType' => $this->resourceType,
            'outcome' => $this->outcome,
            'occurredAt' => $this->occurredAt,
        ];
        if ($this->resourceId !== null) {
            $body['resourceId'] = $this->resourceId;
        }

        return $body;
    }
}
