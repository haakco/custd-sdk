<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteAISettings is the tenant's AI policy, its own keys and the terms versions. */
final readonly class SiteAISettings
{
    /**
     * @param SiteAIMode::* $aiMode
     * @param SiteAIProvider::* $aiProvider
     * @param list<SiteAIKey> $keys
     * @param SiteAIKeyAttention::*|null $keyAttention
     */
    public function __construct(
        public string $aiMode,
        public string $aiProvider,
        public int $monthlyCapUsdMicros,
        public array $keys,
        public ?string $keyAttention,
        public ?string $currentTermsVersion,
        public ?string $acceptedTermsVersion,
        public ?string $consentAcceptedAt,
        public bool $ownKeyAvailable = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'aiMode'),
            Fields::string($payload, 'aiProvider'),
            Fields::integer($payload, 'monthlyCapUsdMicros'),
            array_map(SiteAIKey::fromPayload(...), Fields::optionalObjects($payload, 'keys') ?? []),
            Fields::optionalString($payload, 'keyAttention'),
            Fields::optionalString($payload, 'currentTermsVersion'),
            Fields::optionalString($payload, 'acceptedTermsVersion'),
            Fields::optionalString($payload, 'consentAcceptedAt'),
            Fields::optionalBoolean($payload, 'ownKeyAvailable') ?? false,
        );
    }
}
