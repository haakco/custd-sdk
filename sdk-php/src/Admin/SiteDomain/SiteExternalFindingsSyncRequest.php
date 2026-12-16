<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** Replaces the active external findings reported for a domain by one reporter. */
final readonly class SiteExternalFindingsSyncRequest
{
    /**
     * @param list<SiteExternalFindingInput> $findings
     */
    public function __construct(
        public string $reporter,
        public array $findings,
    ) {
    }

    /**
     * @return array{
     *     reporter: string,
     *     findings: list<array{
     *         rule: string,
     *         url: string,
     *         severity: string,
     *         title: string,
     *         evidence: string,
     *         fix: string,
     *         source: string,
     *     }>,
     * }
     */
    public function toPayload(): array
    {
        return [
            'reporter' => $this->reporter,
            'findings' => array_map(
                static fn (SiteExternalFindingInput $finding): array => $finding->toPayload(),
                $this->findings,
            ),
        ];
    }
}
