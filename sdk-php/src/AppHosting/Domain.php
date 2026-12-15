<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * One of the app's own domains, with the DNS records to add now. target is pages or server; state is proof_needed, dns_pending,
 * https_pending, ready or removing. companyDomain is the company domain that covers the name, or the one to prove first. In
 * proof_needed, records carries that company domain's TXT record, which proves every name under it; records is empty when the
 * record is not known until the next check.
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
        public ?string $companyDomain = null,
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
            Fields::optionalString($payload, 'companyDomain'),
        );
    }
}
