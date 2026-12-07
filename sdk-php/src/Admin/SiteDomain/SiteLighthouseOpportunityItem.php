<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteLighthouseOpportunityItem is one resource behind an opportunity. */
final readonly class SiteLighthouseOpportunityItem
{
    public function __construct(
        public string $url,
        public ?int $totalBytes = null,
        public ?int $wastedBytes = null,
        public ?int $wastedMs = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'url'),
            Fields::optionalInteger($payload, 'totalBytes'),
            Fields::optionalInteger($payload, 'wastedBytes'),
            Fields::optionalInteger($payload, 'wastedMs'),
        );
    }
}
