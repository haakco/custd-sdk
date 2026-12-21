<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDomainMoveDiffRecord summarizes one record change between the before and after snapshots. */
final readonly class SiteDomainMoveDiffRecord
{
    /**
     * @param SiteDNSRecordType::* $recordType
     * @param list<string> $before
     * @param list<string> $after
     */
    public function __construct(
        public string $host,
        public string $recordType,
        public array $before,
        public array $after,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'host'),
            Fields::string($payload, 'recordType'),
            Fields::optionalStrings($payload, 'before') ?? [],
            Fields::optionalStrings($payload, 'after') ?? [],
        );
    }
}
