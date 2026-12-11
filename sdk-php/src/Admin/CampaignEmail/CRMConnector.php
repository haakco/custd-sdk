<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CRMConnector
{
    /** @param array<string, string> $fieldMapping */
    public function __construct(
        public string $uuid,
        public string $name,
        public string $endpointUrl,
        public string $authHeaderName,
        public bool $hasCredential,
        public array $fieldMapping,
        public bool $enabled,
        public ?string $revokedAt,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'endpointUrl'),
            Fields::string($payload, 'authHeaderName'),
            Fields::boolean($payload, 'hasCredential'),
            Fields::optionalStringMap($payload, 'fieldMapping'),
            Fields::boolean($payload, 'enabled'),
            Fields::optionalString($payload, 'revokedAt'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
