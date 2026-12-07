<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDNSExpectation is a declared record; observed and since describe its last definite result. */
final readonly class SiteDNSExpectation
{
    /**
     * @param SiteDNSRecordType::* $recordType
     * @param SiteDNSMatch::* $match
     * @param list<string> $values
     * @param SiteDNSExpectationResult::* $result
     * @param list<string> $observed
     */
    public function __construct(
        public string $host,
        public string $recordType,
        public string $match,
        public array $values,
        public string $result,
        public array $observed,
        public ?string $since = null,
        public ?string $checkedAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'host'),
            Fields::string($payload, 'recordType'),
            Fields::string($payload, 'match'),
            Fields::strings($payload, 'values'),
            Fields::string($payload, 'result'),
            Fields::strings($payload, 'observed'),
            Fields::optionalString($payload, 'since'),
            Fields::optionalString($payload, 'checkedAt'),
        );
    }
}
