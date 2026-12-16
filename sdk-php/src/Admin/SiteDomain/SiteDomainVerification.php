<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/**
 * SiteDomainVerification tells the tenant how to prove control of a host:
 * publish either the DNS TXT record or the well-known file. Either is enough.
 * The record proves the company domain $dnsRecordDomain and every name under
 * it, once for the whole company; the file proves this host alone. The DNS
 * fields are null when the company has no domain to prove for the host yet.
 */
final readonly class SiteDomainVerification
{
    public function __construct(
        public string $fileUrl,
        public string $fileContent,
        public ?string $dnsRecordName = null,
        public ?string $dnsRecordValue = null,
        public ?string $dnsRecordDomain = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'fileUrl'),
            Fields::string($payload, 'fileContent'),
            Fields::optionalString($payload, 'dnsRecordName'),
            Fields::optionalString($payload, 'dnsRecordValue'),
            Fields::optionalString($payload, 'dnsRecordDomain'),
        );
    }
}
