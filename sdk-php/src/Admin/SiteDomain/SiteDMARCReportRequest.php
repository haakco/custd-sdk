<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** SiteDMARCReportRequest is one aggregate report a receiver sent about a domain. */
final readonly class SiteDMARCReportRequest
{
    /**
     * @param string $reportKey identifies the report; sending the same one again changes nothing
     * @param string $policyDomain must be the domain the report is added to
     * @param string $periodStart RFC 3339
     * @param string $periodEnd RFC 3339
     * @param list<DMARCSource> $sources
     */
    public function __construct(
        public string $reportKey,
        public string $policyDomain,
        public string $reporter,
        public string $periodStart,
        public string $periodEnd,
        public array $sources,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        return [
            'reportKey' => $this->reportKey,
            'policyDomain' => $this->policyDomain,
            'reporter' => $this->reporter,
            'periodStart' => $this->periodStart,
            'periodEnd' => $this->periodEnd,
            'sources' => array_map(static fn (DMARCSource $source): array => $source->toPayload(), $this->sources),
        ];
    }
}
