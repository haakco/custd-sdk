<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSRecord is one DNS record. */
final readonly class SiteDNSRecord
{
    /**
     * @param SiteDNSRecordType::* $recordType
     */
    public function __construct(
        public string $recordType,
        public string $content,
        public int $ttlSeconds,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'recordType'),
            Fields::string($payload, 'content'),
            Fields::integer($payload, 'ttlSeconds'),
        );
    }
}
