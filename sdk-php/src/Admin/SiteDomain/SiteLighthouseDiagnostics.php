<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteLighthouseDiagnostics says what made a page slow: up to five opportunities, largest savings first. */
final readonly class SiteLighthouseDiagnostics
{
    /**
     * @param list<SiteLighthouseOpportunity> $opportunities
     */
    public function __construct(
        public array $opportunities = [],
        public ?SiteLighthouseLCPElement $lcpElement = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $lcpElement = Fields::optionalObject($payload, 'lcpElement');

        return new self(
            array_map(SiteLighthouseOpportunity::fromPayload(...), Fields::optionalObjects($payload, 'opportunities') ?? []),
            $lcpElement === null ? null : SiteLighthouseLCPElement::fromPayload($lcpElement),
        );
    }
}
