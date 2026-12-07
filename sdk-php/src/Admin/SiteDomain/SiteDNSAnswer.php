<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSAnswer is what one DNS server, named by source, returned. */
final readonly class SiteDNSAnswer
{
    /**
     * @param SiteDNSAnswerStatus::* $status
     * @param list<SiteDNSRecord> $records
     */
    public function __construct(
        public string $source,
        public bool $authoritative,
        public string $status,
        public array $records,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'source'),
            Fields::boolean($payload, 'authoritative'),
            Fields::string($payload, 'status'),
            array_map(SiteDNSRecord::fromPayload(...), Fields::objects($payload, 'records')),
        );
    }
}
