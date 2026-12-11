<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use SensitiveParameter;

/**
 * Add one own provider key, optionally valid only from activeFrom until activeUntil (RFC 3339).
 * Custd checks the key with one small provider call before using it.
 */
final readonly class SiteAIKeyRequest
{
    /** @param SiteAIProvider::* $provider */
    public function __construct(
        public string $provider,
        #[SensitiveParameter] private string $apiKey,
        public ?string $activeFrom = null,
        public ?string $activeUntil = null,
    ) {
    }

    /** @return array{provider: string, apiKey: string, activeFrom?: string, activeUntil?: string} */
    public function serialise(): array
    {
        $body = ['provider' => $this->provider, 'apiKey' => $this->apiKey];
        if ($this->activeFrom !== null) {
            $body['activeFrom'] = $this->activeFrom;
        }
        if ($this->activeUntil !== null) {
            $body['activeUntil'] = $this->activeUntil;
        }

        return $body;
    }
}
