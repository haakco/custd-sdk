<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SiteDNSExpectationsRequest replaces a domain's declared records; an empty list removes them all. */
final readonly class SiteDNSExpectationsRequest
{
    /** @param list<DNSExpectation> $expectations */
    public function __construct(public array $expectations)
    {
    }

    /** @return array{expectations: list<array{host: string, recordType: string, match: string, values: list<string>}>} */
    public function toPayload(): array
    {
        return ['expectations' => array_map(
            static fn (DNSExpectation $expectation): array => $expectation->toPayload(),
            $this->expectations,
        )];
    }
}
