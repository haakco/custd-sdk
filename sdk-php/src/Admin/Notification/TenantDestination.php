<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

use HaakCo\Custd\Fields;

/**
 * TenantDestination is where one event is sent for the tenant. On the email channel recipients are
 * the chosen members who are still members of the company.
 */
final readonly class TenantDestination
{
    /**
     * @param NotificationChannel::* $channel
     * @param NotificationEventSlug::* $eventSlug
     * @param list<AlertMember> $recipients
     */
    public function __construct(
        public string $channel,
        public bool $configured,
        public bool $enabled,
        public string $eventSlug,
        public array $recipients = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'channel'),
            Fields::boolean($payload, 'configured'),
            Fields::boolean($payload, 'enabled'),
            Fields::string($payload, 'eventSlug'),
            AlertMember::listFrom($payload, 'recipients'),
        );
    }
}
