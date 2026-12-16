<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/** One external finding reported for a domain. */
final readonly class SiteExternalFindingInput
{
    /**
     * @param SiteFindingSeverity::* $severity
     */
    public function __construct(
        public string $rule,
        public string $url,
        public string $severity,
        public string $title,
        public string $evidence,
        public string $fix,
        public string $source,
    ) {
    }

    /**
     * @return array{
     *     rule: string,
     *     url: string,
     *     severity: string,
     *     title: string,
     *     evidence: string,
     *     fix: string,
     *     source: string,
     * }
     */
    public function toPayload(): array
    {
        return [
            'rule' => $this->rule,
            'url' => $this->url,
            'severity' => $this->severity,
            'title' => $this->title,
            'evidence' => $this->evidence,
            'fix' => $this->fix,
            'source' => $this->source,
        ];
    }
}
