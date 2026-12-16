<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

use HaakCo\Custd\Fields;

/** Every name under the company's domain another company holds: what a takeover would take, or took. */
final readonly class DomainTakeover
{
    /** @param list<TakeoverHolding> $holdings */
    public function __construct(
        public string $domain,
        public array $holdings,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'domain'),
            array_map(TakeoverHolding::fromPayload(...), Fields::objects($payload, 'holdings')),
        );
    }
}
