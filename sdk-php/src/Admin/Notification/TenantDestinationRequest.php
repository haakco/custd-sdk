<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

/**
 * Replace one event's destination. The email channel sends to the members named by $memberUuids;
 * a UUID that is not a current member is refused with alert_member_unknown.
 */
final readonly class TenantDestinationRequest
{
    /**
     * @param NotificationChannel::* $channel
     * @param list<string> $memberUuids
     */
    public function __construct(
        public string $channel,
        public bool $enabled,
        public array $memberUuids = [],
    ) {
    }

    /** @return array{channel: string, enabled: bool, memberUuids?: list<string>} */
    public function serialise(): array
    {
        $body = ['channel' => $this->channel, 'enabled' => $this->enabled];
        if ($this->memberUuids !== []) {
            $body['memberUuids'] = $this->memberUuids;
        }

        return $body;
    }
}
