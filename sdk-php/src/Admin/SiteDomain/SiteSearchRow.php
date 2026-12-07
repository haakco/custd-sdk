<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteSearchRow is one page URL or query text and its totals. */
final readonly class SiteSearchRow
{
    /**
     * @param SiteSearchProvider::* $provider
     * @param SiteSearchQueryKind::*|null $queryKind
     */
    public function __construct(
        public string $provider,
        public string $key,
        public SiteSearchTotals $totals,
        public ?string $queryKind = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'provider'),
            Fields::string($payload, 'key'),
            SiteSearchTotals::fromPayload(Fields::object($payload, 'totals')),
            Fields::optionalString($payload, 'queryKind'),
        );
    }
}
