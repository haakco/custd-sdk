<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * CreateSiteDomainRequest claims a host for one of the tenant's sites. A site-bound credential
 * (site_domains.manage) leaves the site null and gets its own Site. Anyone else may leave it null
 * too: Custd places the host on the Site holding it with or without www., else the Site named after
 * it, else the only Site, and refuses with SiteDomainClient::SITE_CHOICE_REQUIRED_CODE when that
 * decides no one Site. A tenant with no Site gets one named after the host (tenant-admin only).
 */
final readonly class CreateSiteDomainRequest
{
    /**
     * @param SiteDomainWatch::*|null $watch null watches the domain as a website
     * @param SiteDomainAddressKind::*|null $addressKind null treats the domain as canonical
     */
    public function __construct(
        public ?string $siteUuid,
        public string $host,
        public ?string $watch = null,
        public ?string $addressKind = null,
    ) {
    }

    /**
     * Claim a host without naming its Site: a site-bound credential's own, or the Site Custd places it on.
     *
     * @param SiteDomainWatch::*|null $watch
     * @param SiteDomainAddressKind::*|null $addressKind
     */
    public static function forOwnSite(string $host, ?string $watch = null, ?string $addressKind = null): self
    {
        return new self(null, $host, $watch, $addressKind);
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $payload = [
            'siteUuid' => $this->siteUuid,
            'host' => $this->host,
            'watch' => $this->watch,
            'addressKind' => $this->addressKind,
        ];

        return array_filter($payload, static fn (?string $value): bool => $value !== null && $value !== '');
    }
}
