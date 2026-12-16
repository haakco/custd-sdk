<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\CompanyDomain;

/**
 * Asks to prove a domain. `name` may be any name under it, such as www.example.co.za; a null `scope`
 * uses the server's default, CompanyDomainScope::DOMAIN.
 */
final readonly class CompanyDomainCreateRequest
{
    /** @param CompanyDomainScope::*|null $scope */
    public function __construct(
        public string $name,
        public ?string $scope = null,
    ) {
    }

    /** @return array<string, string> */
    public function serialise(): array
    {
        return array_filter(['name' => $this->name, 'scope' => $this->scope], static fn (?string $value): bool => $value !== null);
    }
}
