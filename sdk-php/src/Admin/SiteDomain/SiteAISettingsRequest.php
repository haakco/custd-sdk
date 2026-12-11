<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

/**
 * Replace settings. Own-key mode needs a usable or checking key of the chosen provider; add keys with
 * {@see \HaakCo\Custd\Admin\SiteAIClient::addKey()}. Omitting the provider keeps the current one.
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
        public ?string $aiProvider = null,
    ) {
    }

    /** @return array{aiMode: string, monthlyCapUsdMicros: int, aiProvider?: string} */
    public function serialise(): array
    {
        $body = ['aiMode' => $this->aiMode, 'monthlyCapUsdMicros' => $this->monthlyCapUsdMicros];
        if ($this->aiProvider !== null) {
            $body['aiProvider'] = $this->aiProvider;
        }

        return $body;
    }
}
