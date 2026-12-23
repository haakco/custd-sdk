<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

use HaakCo\Custd\Fields;

final readonly class NotificationDeliveryStatus
{
    /** @param list<NotificationDeliveryAttempt> $attempts */
    public function __construct(
        public int $attemptCount,
        public string $channel,
        public string $createdAt,
        public string $deliveryUuid,
        public string $messageUuid,
        public string $state,
        public string $templateId,
        public string $updatedAt,
        public ?string $failureReason = null,
        public ?string $lastErrorClass = null,
        public ?string $nextAction = null,
        public ?string $providerMessageId = null,
        public ?string $sentAt = null,
        public ?string $terminalAt = null,
        public ?NotificationHostingAcceptance $hostingAcceptance = null,
        public array $attempts = [],
        public ?string $bouncedAt = null,
        public ?string $cancelledAt = null,
        public ?int $lastProviderStatus = null,
        public ?string $nextAttemptAt = null,
        public ?string $providerDeliveryStatus = null,
        public ?string $providerReceiptAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $acceptance = Fields::optionalObject($payload, 'hostingAcceptance');

        return new self(
            Fields::integer($payload, 'attemptCount'),
            Fields::string($payload, 'channel'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'deliveryUuid'),
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'state'),
            Fields::string($payload, 'templateId'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'failureReason'),
            Fields::optionalString($payload, 'lastErrorClass'),
            Fields::optionalString($payload, 'nextAction'),
            Fields::optionalString($payload, 'providerMessageId'),
            Fields::optionalString($payload, 'sentAt'),
            Fields::optionalString($payload, 'terminalAt'),
            $acceptance === null ? null : NotificationHostingAcceptance::fromPayload($acceptance),
            array_map(NotificationDeliveryAttempt::fromPayload(...), Fields::optionalObjects($payload, 'attempts') ?? []),
            Fields::optionalString($payload, 'bouncedAt'),
            Fields::optionalString($payload, 'cancelledAt'),
            Fields::optionalInteger($payload, 'lastProviderStatus'),
            Fields::optionalString($payload, 'nextAttemptAt'),
            Fields::optionalString($payload, 'providerDeliveryStatus'),
            Fields::optionalString($payload, 'providerReceiptAt'),
        );
    }
}
