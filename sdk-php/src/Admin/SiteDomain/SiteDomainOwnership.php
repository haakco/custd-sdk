<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/**
 * SiteDomainOwnership is the proof of control and what the last check saw.
 * $companyDomainUuid and $companyDomain name the company domain whose proof
 * verifies this one, set when $verifiedBy is dns, operator or parent.
 */
final readonly class SiteDomainOwnership
{
    /**
     * @param SiteDomainVerifiedBy::*|null $verifiedBy
     */
    public function __construct(
        public bool $verified,
        public SiteDomainVerification $instructions,
        public ?string $verifiedAt = null,
        public ?string $verifiedBy = null,
        public ?string $lastCheckedAt = null,
        public ?string $lastCheckFailure = null,
        public ?string $companyDomainUuid = null,
        public ?string $companyDomain = null,
        public ?SiteDomainAttestation $attestation = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'verified'),
            SiteDomainVerification::fromPayload(Fields::object($payload, 'instructions')),
            Fields::optionalString($payload, 'verifiedAt'),
            Fields::optionalString($payload, 'verifiedBy'),
            Fields::optionalString($payload, 'lastCheckedAt'),
            Fields::optionalString($payload, 'lastCheckFailure'),
            Fields::optionalString($payload, 'companyDomainUuid'),
            Fields::optionalString($payload, 'companyDomain'),
            self::attestation(Fields::optionalObject($payload, 'attestation')),
        );
    }

    private static function attestation(?\stdClass $payload): ?SiteDomainAttestation
    {
        return $payload === null ? null : SiteDomainAttestation::fromPayload($payload);
    }
}
