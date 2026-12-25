<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * One app notification recorded by FakeCustd.
 */
final readonly class FakeSentNotification
{
    /**
     * @param array<string, mixed> $payload
     */
    public function __construct(
        public string $slug,
        public string $sourceKey,
        public string $channel,
        public string $templateKey,
        public string $messageUuid,
        public string $deliveryUuid,
        public string $state,
        public array $payload,
    ) {
    }
}
