<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

use HaakCo\Custd\Fields;

final readonly class NotificationWebhookSecret
{
    /**
     * @param NotificationWebhookKind::* $kind
     * @param list<string> $eventTypes
     */
    public function __construct(
        public string $createdAt,
        public bool $enabled,
        public string $endpoint,
        public string $kind,
        public string $name,
        public string $signingSecret,
        public string $updatedAt,
        public string $uuid,
        public ?string $appSlug = null,
        public ?string $environmentId = null,
        public array $eventTypes = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'createdAt'),
            Fields::boolean($payload, 'enabled'),
            Fields::string($payload, 'endpoint'),
            Fields::string($payload, 'kind'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'signingSecret'),
            Fields::string($payload, 'updatedAt'),
            Fields::string($payload, 'uuid'),
            Fields::optionalString($payload, 'appSlug'),
            Fields::optionalString($payload, 'environmentId'),
            Fields::optionalStrings($payload, 'eventTypes') ?? [],
        );
    }
}
