<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Admin\Notification\NotificationDeliveryAttempt;
use HaakCo\Custd\Fields;

/** Current delivery state of an app notification identified by source key. */
final readonly class NotificationDeliveryStatus
{
    /** @param list<NotificationDeliveryAttempt> $attempts */
    public function __construct(
        public string $messageUuid,
        public string $deliveryUuid,
        public string $sourceKey,
        public string $appSlug,
        public string $channel,
        public string $state,
        public int $attemptCount,
        public string $createdAt,
        public string $updatedAt,
        public ?string $scheduledAt = null,
        public ?string $sentAt = null,
        public ?string $cancelledAt = null,
        public ?string $terminalAt = null,
        public ?string $providerMessageId = null,
        public ?string $providerReceiptAt = null,
        public ?string $failureReason = null,
        public ?string $lastErrorClass = null,
        public array $attempts = [],
        public ?string $bouncedAt = null,
        public ?int $lastProviderStatus = null,
        public ?string $nextAction = null,
        public ?string $providerDeliveryStatus = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'deliveryUuid'),
            Fields::string($payload, 'sourceKey'),
            Fields::string($payload, 'appSlug'),
            Fields::string($payload, 'channel'),
            Fields::string($payload, 'state'),
            Fields::integer($payload, 'attemptCount'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'scheduledAt'),
            Fields::optionalString($payload, 'sentAt'),
            Fields::optionalString($payload, 'cancelledAt'),
            Fields::optionalString($payload, 'terminalAt'),
            Fields::optionalString($payload, 'providerMessageId'),
            Fields::optionalString($payload, 'providerReceiptAt'),
            Fields::optionalString($payload, 'failureReason'),
            Fields::optionalString($payload, 'lastErrorClass'),
            array_map(NotificationDeliveryAttempt::fromPayload(...), Fields::optionalObjects($payload, 'attempts') ?? []),
            Fields::optionalString($payload, 'bouncedAt'),
            Fields::optionalInteger($payload, 'lastProviderStatus'),
            Fields::optionalString($payload, 'nextAction'),
            Fields::optionalString($payload, 'providerDeliveryStatus'),
        );
    }
}
