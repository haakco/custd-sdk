<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Storage;

use HaakCo\Custd\Fields;

/**
 * StorageAlertRule watches a tenant's storage against a percent of its limit. Who hears about a
 * crossing is the tenant's notification destination for the storage_alert_triggered event.
 */
final readonly class StorageAlertRule
{
    public function __construct(
        public string $createdAt,
        public bool $enabled,
        public string $metric,
        public string $ruleId,
        public string $tenantSlug,
        public int $thresholdPercent,
        public string $updatedAt,
        public ?StorageAlertEvaluation $evaluation = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $evaluation = Fields::optionalObject($payload, 'evaluation');

        return new self(
            Fields::string($payload, 'createdAt'),
            Fields::boolean($payload, 'enabled'),
            Fields::string($payload, 'metric'),
            Fields::string($payload, 'ruleId'),
            Fields::string($payload, 'tenantSlug'),
            Fields::integer($payload, 'thresholdPercent'),
            Fields::string($payload, 'updatedAt'),
            $evaluation === null ? null : StorageAlertEvaluation::fromPayload($evaluation),
        );
    }
}
