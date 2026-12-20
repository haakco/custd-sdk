<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

/** Request payload to create or update an environment's account-change webhook configuration. */
final readonly class EnvironmentAccountWebhookUpsertRequest
{
    /**
     * @param list<string> $eventTypes
     */
    public function __construct(
        public string $endpointUrl,
        public bool $enabled,
        public array $eventTypes,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'endpointUrl' => $this->endpointUrl,
            'enabled' => $this->enabled,
            'eventTypes' => $this->eventTypes,
        ];
    }
}
