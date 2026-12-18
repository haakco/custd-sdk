<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\AuthProject;

use HaakCo\Custd\Fields;

/** Configured account-change webhook for an auth project environment. */
final readonly class EnvironmentAccountWebhook
{
    /**
     * @param list<string> $eventTypes
     */
    public function __construct(
        public string $id,
        public string $companyId,
        public string $environmentId,
        public string $endpointUrl,
        public bool $enabled,
        public array $eventTypes,
        public string $createdAt,
        public ?string $subscriptionId = null,
    ) {
    }

    public static function fromPayload(mixed $payload): self
    {
        $object = Fields::jsonObject($payload, 'auth-project account webhook');

        return new self(
            Fields::string($object, 'id'),
            Fields::string($object, 'companyId'),
            Fields::string($object, 'environmentId'),
            Fields::string($object, 'endpointUrl'),
            Fields::boolean($object, 'enabled'),
            Fields::strings($object, 'eventTypes'),
            Fields::string($object, 'createdAt'),
            Fields::optionalString($object, 'subscriptionId'),
        );
    }
}
