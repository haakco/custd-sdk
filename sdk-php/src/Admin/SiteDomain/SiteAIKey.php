<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteAIKey is one of the tenant's own provider keys. The key itself is never returned. */
final readonly class SiteAIKey
{
    /**
     * @param SiteAIProvider::* $provider
     * @param SiteAIKeyStatus::* $status
     * @param SiteAIKeyCheckFailure::*|null $checkFailure
     * @param SiteAIKeyRefusal::*|null $refusalReason
     */
    public function __construct(
        public string $uuid,
        public string $provider,
        public string $addedAt,
        public string $status,
        public ?string $activeFrom = null,
        public ?string $activeUntil = null,
        public ?string $verifiedAt = null,
        public ?string $refusedAt = null,
        public ?string $checkFailure = null,
        public ?string $refusalReason = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'provider'),
            Fields::string($payload, 'addedAt'),
            Fields::string($payload, 'status'),
            Fields::optionalString($payload, 'activeFrom'),
            Fields::optionalString($payload, 'activeUntil'),
            Fields::optionalString($payload, 'verifiedAt'),
            Fields::optionalString($payload, 'refusedAt'),
            Fields::optionalString($payload, 'checkFailure'),
            Fields::optionalString($payload, 'refusalReason'),
        );
    }
}
