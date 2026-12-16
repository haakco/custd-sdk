<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

use HaakCo\Custd\Fields;

/** Every domain of the company, by name. */
final readonly class CompanyDomainList
{
    /** @param list<CompanyDomain> $domains */
    public function __construct(
        public array $domains,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(CompanyDomain::fromPayload(...), Fields::objects($payload, 'domains')));
    }
}
