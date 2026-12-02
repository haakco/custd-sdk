<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppAuditEventBatch is 1 to 100 audit events.
 */
final readonly class AppAuditEventBatch
{
    /**
     * @param list<AppAuditEvent> $events
     */
    public function __construct(
        public array $events,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'events' => array_map(static fn (AppAuditEvent $item): array => $item->serialise(), $this->events),
        ];
    }
}
