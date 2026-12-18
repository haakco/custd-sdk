<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

/** Request payload to cancel a scheduled app notification by source key. */
final readonly class CancelNotificationRequest
{
    public function __construct(
        public string $sourceKey,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'sourceKey' => $this->sourceKey,
        ];
    }
}
