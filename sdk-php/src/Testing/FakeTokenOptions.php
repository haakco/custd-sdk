<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * Options for FakeCustd::mintToken().
 */
final readonly class FakeTokenOptions
{
    /**
     * @param list<string>|null $roles
     * @param list<string>|null $permissions
     * @param string|list<string>|null $audience
     * @param list<string>|null $amr
     * @param list<string>|null $groups
     * @param array<string, mixed> $extraExt
     * @param array<string, mixed> $extraClaims
     */
    public function __construct(
        public string $subject = '0190f1a2-0000-7000-8000-000000000001',
        public string $organisationId = '0190f1a2-0000-7000-8000-0000000000bb',
        public string $role = 'member',
        public ?array $roles = null,
        public ?array $permissions = null,
        public ?string $environmentId = null,
        public string|array|null $audience = null,
        public ?string $issuer = null,
        public string $acr = '',
        public ?array $amr = null,
        public ?int $authTime = null,
        public ?array $groups = null,
        public int $expiresInSeconds = 270,
        public ?int $notBefore = null,
        public ?int $now = null,
        public ?string $kid = null,
        public array $extraExt = [],
        public array $extraClaims = [],
    ) {
    }
}
