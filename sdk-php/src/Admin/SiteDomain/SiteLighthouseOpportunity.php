<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteLighthouseOpportunity is one speed improvement; items samples the itemCount resources behind it. */
final readonly class SiteLighthouseOpportunity
{
    /**
     * @param list<SiteLighthouseOpportunityItem> $items
     */
    public function __construct(
        public string $id,
        public string $title,
        public ?string $displayValue = null,
        public ?int $savingsMs = null,
        public ?int $savingsBytes = null,
        public ?int $itemCount = null,
        public array $items = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'title'),
            Fields::optionalString($payload, 'displayValue'),
            Fields::optionalInteger($payload, 'savingsMs'),
            Fields::optionalInteger($payload, 'savingsBytes'),
            Fields::optionalInteger($payload, 'itemCount'),
            array_map(SiteLighthouseOpportunityItem::fromPayload(...), Fields::optionalObjects($payload, 'items') ?? []),
        );
    }
}
