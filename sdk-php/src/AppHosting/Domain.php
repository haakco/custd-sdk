<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * One of the app's own domains, with the DNS records to add now. target is pages or server; state is proof_needed, dns_pending,
 * https_pending, ready or removing.
 */
final readonly class Domain
{
    /** @param list<DomainRecord> $records */
    public function __construct(
        public string $id,
        public string $hostname,
        public string $target,
        public string $state,
        public array $records,
        public bool $main,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'id'),
            Fields::string($payload, 'hostname'),
            Fields::string($payload, 'target'),
            Fields::string($payload, 'state'),
            array_map(DomainRecord::fromPayload(...), Fields::optionalObjects($payload, 'records') ?? []),
            Fields::boolean($payload, 'main'),
        );
    }
}
