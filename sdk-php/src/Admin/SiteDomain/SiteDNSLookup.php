<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSLookup is one name and record type; agreed is false when the servers gave different records. */
final readonly class SiteDNSLookup
{
    /**
     * @param SiteDNSPurpose::* $purpose
     * @param SiteDNSRecordType::* $recordType
     * @param SiteDNSOutcome::* $outcome
     * @param list<SiteDNSRecord> $records
     * @param list<SiteDNSAnswer> $answers
     */
    public function __construct(
        public string $purpose,
        public string $host,
        public string $recordType,
        public string $outcome,
        public array $records,
        public bool $agreed,
        public array $answers,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'purpose'),
            Fields::string($payload, 'host'),
            Fields::string($payload, 'recordType'),
            Fields::string($payload, 'outcome'),
            array_map(SiteDNSRecord::fromPayload(...), Fields::objects($payload, 'records')),
            Fields::boolean($payload, 'agreed'),
            array_map(SiteDNSAnswer::fromPayload(...), Fields::objects($payload, 'answers')),
        );
    }
}
