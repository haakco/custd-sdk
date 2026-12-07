<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteLighthouseLCPElement is the page's largest contentful paint element. */
final readonly class SiteLighthouseLCPElement
{
    public function __construct(
        public ?string $selector = null,
        public ?string $label = null,
        public ?string $snippet = null,
        public ?int $timingMs = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalString($payload, 'selector'),
            Fields::optionalString($payload, 'label'),
            Fields::optionalString($payload, 'snippet'),
            Fields::optionalInteger($payload, 'timingMs'),
        );
    }
}
