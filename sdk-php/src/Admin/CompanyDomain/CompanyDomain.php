<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

use HaakCo\Custd\Fields;

/**
 * A domain a company has proven, or asked to prove. `state` is a CompanyDomainState and `provenBy` a
 * CompanyDomainProofMethod; `provenAt` and `provenBy` are set once it is proven, and `lastCheckFailure`
 * says what the last lookup saw when it found no record.
 */
final readonly class CompanyDomain
{
    public function __construct(
        public string $companyDomainUuid,
        public string $name,
        public string $state,
        public ?string $provenAt,
        public ?string $provenBy,
        public ?string $lastCheckedAt,
        public ?string $lastCheckFailure,
        public CompanyDomainRecord $record,
        public string $createdAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'companyDomainUuid'),
            Fields::string($payload, 'name'),
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'provenAt'),
            Fields::optionalString($payload, 'provenBy'),
            Fields::optionalString($payload, 'lastCheckedAt'),
            Fields::optionalString($payload, 'lastCheckFailure'),
            CompanyDomainRecord::fromPayload(Fields::object($payload, 'record')),
            Fields::string($payload, 'createdAt'),
        );
    }
}
