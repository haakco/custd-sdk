<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

use HaakCo\Custd\Fields;

/** One attempt to hand a notification delivery to its provider. */
final readonly class NotificationDeliveryAttempt
{
    public function __construct(
        public int $attemptNumber,
        public string $attemptedAt,
        public int $durationMs,
        public string $outcome,
        public ?string $errorClass = null,
        public ?int $providerStatus = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'attemptNumber'),
            Fields::string($payload, 'attemptedAt'),
            Fields::integer($payload, 'durationMs'),
            Fields::string($payload, 'outcome'),
            Fields::optionalString($payload, 'errorClass'),
            Fields::optionalInteger($payload, 'providerStatus'),
        );
    }
}
