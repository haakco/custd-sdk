<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\DomainRelease;

use HaakCo\Custd\Fields;

/** The company's holdings of the name after the release. */
final readonly class DomainRelease
{
    /** @param list<DomainHolding> $holdings */
    public function __construct(
        public string $name,
        public string $companySlug,
        public array $holdings,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'name'),
            Fields::string($payload, 'companySlug'),
            array_map(DomainHolding::fromPayload(...), Fields::objects($payload, 'holdings')),
        );
    }
}
