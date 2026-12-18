<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Fields;

/** Result of accepting or scheduling an app notification. */
final readonly class SendNotificationResult
{
    public function __construct(
        public string $messageUuid,
        public string $deliveryUuid,
        public string $sourceKey,
        public string $channel,
        public string $templateKey,
        public int $templateVersion,
        public string $state,
        public ?string $scheduledAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'deliveryUuid'),
            Fields::string($payload, 'sourceKey'),
            Fields::string($payload, 'channel'),
            Fields::string($payload, 'templateKey'),
            Fields::integer($payload, 'templateVersion'),
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'scheduledAt'),
        );
    }
}
