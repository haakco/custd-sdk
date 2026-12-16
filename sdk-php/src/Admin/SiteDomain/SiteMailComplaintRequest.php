<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * SiteMailComplaintRequest records one summary mail complaint report for a domain.
 * Raw messages, subjects, bodies, and recipient addresses are never accepted or kept.
 */
final readonly class SiteMailComplaintRequest
{
    /**
     * @param  string  $reportKey  identifies the complaint report; sending the same one again changes nothing
     * @param  MailComplaintProvider::*  $provider
     * @param  int  $incidents  number of complaint incidents represented by this report (1..1000000)
     * @param  list<string>  $reportedDomains  optional list of up to 20 normalized sending domains named in the report
     * @param  string|null  $reportedAt  optional RFC 3339 timestamp reported by the provider
     */
    public function __construct(
        public string $reportKey,
        public string $provider,
        public int $incidents,
        public array $reportedDomains = [],
        public ?string $reportedAt = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function toPayload(): array
    {
        $payload = [
            'reportKey' => $this->reportKey,
            'provider' => $this->provider,
            'incidents' => $this->incidents,
        ];
        if ($this->reportedDomains !== []) {
            $payload['reportedDomains'] = $this->reportedDomains;
        }
        if ($this->reportedAt !== null) {
            $payload['reportedAt'] = $this->reportedAt;
        }

        return $payload;
    }
}
