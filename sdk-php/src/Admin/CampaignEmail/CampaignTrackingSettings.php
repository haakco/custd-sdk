<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CampaignEmail;

use HaakCo\Custd\Fields;

final readonly class CampaignTrackingSettings
{
    public function __construct(
        public bool $trackingEnabled,
        public bool $openTrackingEnabled,
        public bool $clickTrackingEnabled,
        public string $brandedBaseUrl,
        public bool $archiveEnabled,
        public int $archiveRetentionDays,
        public bool $operatorArchiveAllowed,
        public ?string $updatedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'trackingEnabled'),
            Fields::boolean($payload, 'openTrackingEnabled'),
            Fields::boolean($payload, 'clickTrackingEnabled'),
            Fields::string($payload, 'brandedBaseUrl'),
            Fields::boolean($payload, 'archiveEnabled'),
            Fields::integer($payload, 'archiveRetentionDays'),
            Fields::boolean($payload, 'operatorArchiveAllowed'),
            Fields::optionalString($payload, 'updatedAt'),
        );
    }
}
