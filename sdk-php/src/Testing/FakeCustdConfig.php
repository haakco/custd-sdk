<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * Configuration for an in-memory FakeCustd instance.
 */
final readonly class FakeCustdConfig
{
    public const DEFAULT_API_URL = 'https://api.custd.test';
    public const DEFAULT_ISSUER = 'https://login.custd.test';
    public const DEFAULT_ENVIRONMENT_ID = '0190f1a2-0000-7000-8000-0000000000e1';
    public const DEFAULT_AUDIENCE = 'fake-app-api';

    /**
     * @param (\Closure(): float)|null $clock Returns Unix seconds and sets every time the fake writes; the system
     *     clock by default.
     */
    public function __construct(
        public string $apiUrl = self::DEFAULT_API_URL,
        public string $issuer = self::DEFAULT_ISSUER,
        public string $environmentId = self::DEFAULT_ENVIRONMENT_ID,
        public string $audience = self::DEFAULT_AUDIENCE,
        public string $apiAudience = 'custd',
        public string $clientId = 'fake-app-server',
        #[\SensitiveParameter] public string $clientSecret = 'fake-app-secret',
        public string $projectId = '0190f1a2-0000-7000-8000-0000000000aa',
        public string $companyId = '0190f1a2-0000-7000-8000-0000000000cc',
        public ?\Closure $clock = null,
    ) {
    }

    /**
     * @return array<string, mixed>
     */
    public function __debugInfo(): array
    {
        return ['clientSecret' => '<redacted>'] + get_object_vars($this);
    }
}
