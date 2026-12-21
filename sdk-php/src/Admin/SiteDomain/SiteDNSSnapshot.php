<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSSnapshot is every lookup of one completed check. */
final readonly class SiteDNSSnapshot
{
    /**
     * @param list<SiteDNSLookup> $lookups
     */
    public function __construct(
        public string $checkedAt,
        public array $lookups,
        public ?SiteDNSHealth $health = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $health = Fields::optionalObject($payload, 'health');

        return new self(
            Fields::string($payload, 'checkedAt'),
            array_map(SiteDNSLookup::fromPayload(...), Fields::objects($payload, 'lookups')),
            $health === null ? null : SiteDNSHealth::fromPayload($health),
        );
    }
}
