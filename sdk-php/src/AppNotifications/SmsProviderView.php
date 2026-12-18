<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppNotifications;

use HaakCo\Custd\Fields;

/** Configured SMS provider view returned by notification-api. */
final readonly class SmsProviderView
{
    public function __construct(
        public string $id,
        public string $appSlug,
        public string $projectId,
        public string $environmentId,
        public string $providerSlug,
        public string $secretId,
        public string $apiBaseUrl,
        public int $rateLimitPerMinute,
        public int $dailyCap,
        public bool $enabled,
        public string $createdAt,
        public string $updatedAt,
        public ?string $senderId = null,
        public ?string $callbackToken = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'appSlug'),
            Fields::string($payload, 'projectId'),
            Fields::string($payload, 'environmentId'),
            Fields::string($payload, 'providerSlug'),
            Fields::string($payload, 'secretId'),
            Fields::string($payload, 'apiBaseUrl'),
            Fields::integer($payload, 'rateLimitPerMinute'),
            Fields::integer($payload, 'dailyCap'),
            Fields::boolean($payload, 'enabled'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'senderId'),
            Fields::optionalString($payload, 'callbackToken'),
        );
    }
}
