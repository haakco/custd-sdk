<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSExpectationList is a domain's declared records and their results. */
final readonly class SiteDNSExpectationList
{
    /** @param list<SiteDNSExpectation> $expectations */
    public function __construct(public array $expectations)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(SiteDNSExpectation::fromPayload(...), Fields::objects($payload, 'expectations')));
    }
}
