<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * DNSExpectation is one record set the domain should publish. The host is the domain or a name
 * beneath it. Values are record contents for exact, senders such as include:x or ip4:x for spf, and
 * tags such as rua=mailto:x for dmarc, which alone may have none.
 */
final readonly class DNSExpectation
{
    /**
     * @param SiteDNSRecordType::* $recordType any but SOA
     * @param SiteDNSMatch::* $match
     * @param list<string> $values
     */
    public function __construct(
        public string $host,
        public string $recordType,
        public string $match,
        public array $values,
    ) {
    }

    /** @return array{host: string, recordType: string, match: string, values: list<string>} */
    public function toPayload(): array
    {
        return [
            'host' => $this->host,
            'recordType' => $this->recordType,
            'match' => $this->match,
            'values' => $this->values,
        ];
    }
}
