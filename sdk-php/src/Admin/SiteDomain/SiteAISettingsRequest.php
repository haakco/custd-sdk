<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use SensitiveParameter;

/**
 * Replace settings; omitting the key can retain an existing own key. Omitting the provider keeps the current one;
 * changing it requires a new key.
 */
final readonly class SiteAISettingsRequest
{
    /**
     * @param SiteAIMode::* $aiMode
     * @param SiteAIProvider::*|null $aiProvider
     */
    public function __construct(
        public string $aiMode,
        public int $monthlyCapUsdMicros,
        #[SensitiveParameter] private ?string $apiKey = null,
        public ?string $aiProvider = null,
    ) {
    }

    /** @return array{aiMode: string, monthlyCapUsdMicros: int, aiProvider?: string, apiKey?: string} */
    public function serialise(): array
    {
        $body = ['aiMode' => $this->aiMode, 'monthlyCapUsdMicros' => $this->monthlyCapUsdMicros];
        if ($this->aiProvider !== null) {
            $body['aiProvider'] = $this->aiProvider;
        }

        return $this->apiKey === null ? $body : $body + ['apiKey' => $this->apiKey];
    }
}
