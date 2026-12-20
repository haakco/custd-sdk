<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Fields;

/** Result of cancelling a scheduled app notification. */
final readonly class CancelNotificationResult
{
    public function __construct(
        public string $messageUuid,
        public string $deliveryUuid,
        public string $sourceKey,
        public string $state,
        public string $cancelledAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'messageUuid'),
            Fields::string($payload, 'deliveryUuid'),
            Fields::string($payload, 'sourceKey'),
            Fields::string($payload, 'state'),
            Fields::string($payload, 'cancelledAt'),
        );
    }
}
