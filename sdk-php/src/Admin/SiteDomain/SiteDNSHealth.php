<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSHealth summarizes delegation, DNSSEC, CAA, and nameserver safety observations from one check. */
final readonly class SiteDNSHealth
{
    /**
     * @param list<string> $parentNameservers
     * @param list<string> $zoneNameservers
     * @param list<string> $openRecursion
     * @param list<string> $openAxfr
     * @param list<string> $danglingCnames
     * @param list<string> $caaIssuers
     */
    public function __construct(
        public array $parentNameservers = [],
        public array $zoneNameservers = [],
        public ?bool $glueMatched = null,
        public ?bool $authoritativeAll = null,
        public ?bool $soaAgreed = null,
        public ?int $distinctNetworks = null,
        public array $openRecursion = [],
        public array $openAxfr = [],
        public array $danglingCnames = [],
        public ?bool $dnssecSigned = null,
        public ?bool $dsMatchesDnskey = null,
        public ?string $rrsigEarliestExpiry = null,
        public ?string $dnssecAlgorithms = null,
        public array $caaIssuers = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::optionalStrings($payload, 'parentNameservers') ?? [],
            Fields::optionalStrings($payload, 'zoneNameservers') ?? [],
            Fields::optionalBoolean($payload, 'glueMatched'),
            Fields::optionalBoolean($payload, 'authoritativeAll'),
            Fields::optionalBoolean($payload, 'soaAgreed'),
            Fields::optionalInteger($payload, 'distinctNetworks'),
            Fields::optionalStrings($payload, 'openRecursion') ?? [],
            Fields::optionalStrings($payload, 'openAxfr') ?? [],
            Fields::optionalStrings($payload, 'danglingCnames') ?? [],
            Fields::optionalBoolean($payload, 'dnssecSigned'),
            Fields::optionalBoolean($payload, 'dsMatchesDnskey'),
            Fields::optionalString($payload, 'rrsigEarliestExpiry'),
            Fields::optionalString($payload, 'dnssecAlgorithms'),
            Fields::optionalStrings($payload, 'caaIssuers') ?? [],
        );
    }
}
