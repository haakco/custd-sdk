<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Notification;

final readonly class NotificationWebhookCreateRequest
{
    /**
     * $appSlug, $environmentId and $eventTypes narrow the subscription; unset, it receives every notification.
     *
     * @param NotificationWebhookKind::*|null $kind
     * @param list<string> $eventTypes
     */
    public function __construct(
        public string $companySlug,
        public bool $enabled,
        public string $endpoint,
        public string $name,
        public ?string $kind = null,
        public ?string $appSlug = null,
        public ?string $environmentId = null,
        public array $eventTypes = [],
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'companySlug' => $this->companySlug,
            'enabled' => $this->enabled,
            'endpoint' => $this->endpoint,
            'name' => $this->name,
        ];
        if ($this->kind !== null) {
            $body['kind'] = $this->kind;
        }
        if ($this->appSlug !== null) {
            $body['appSlug'] = $this->appSlug;
        }
        if ($this->environmentId !== null) {
            $body['environmentId'] = $this->environmentId;
        }
        if ($this->eventTypes !== []) {
            $body['eventTypes'] = $this->eventTypes;
        }

        return $body;
    }
}
