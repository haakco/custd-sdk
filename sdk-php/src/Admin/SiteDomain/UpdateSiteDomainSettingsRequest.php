<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * UpdateSiteDomainSettingsRequest updates how Custd watches a domain and whether it is canonical or temporary.
 */
final readonly class UpdateSiteDomainSettingsRequest
{
    /**
     * @param SiteDomainWatch::*|null $watch
     * @param SiteDomainAddressKind::*|null $addressKind
     */
    public function __construct(
        public ?string $watch = null,
        public ?string $addressKind = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        $payload = ['watch' => $this->watch, 'addressKind' => $this->addressKind];

        return array_filter($payload, static fn (?string $value): bool => $value !== null && $value !== '');
    }
}
