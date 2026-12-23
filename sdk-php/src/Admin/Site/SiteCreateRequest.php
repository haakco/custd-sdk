<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

final readonly class SiteCreateRequest
{
    /**
     * @param list<string> $allowedOrigins
     * @param list<string>|null $allowedEnvironments
     * @param string|null $identityMode cookieless (the default) or extended
     */
    public function __construct(
        public array $allowedOrigins,
        public string $companySlug,
        public string $environment,
        public SiteIngestTarget $ingestTarget,
        public string $name,
        public ?array $allowedEnvironments = null,
        public ?int $rateLimitPerMinute = null,
        public ?int $retentionDays = null,
        public ?string $identityMode = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $body = [
            'allowedOrigins' => $this->allowedOrigins,
            'companySlug' => $this->companySlug,
            'environment' => $this->environment,
            'ingestTarget' => $this->ingestTarget->serialise(),
            'name' => $this->name,
        ];
        if ($this->allowedEnvironments !== null) {
            $body['allowedEnvironments'] = $this->allowedEnvironments;
        }
        if ($this->rateLimitPerMinute !== null) {
            $body['rateLimitPerMinute'] = $this->rateLimitPerMinute;
        }
        if ($this->retentionDays !== null) {
            $body['retentionDays'] = $this->retentionDays;
        }
        if ($this->identityMode !== null) {
            $body['identityMode'] = $this->identityMode;
        }

        return $body;
    }
}
