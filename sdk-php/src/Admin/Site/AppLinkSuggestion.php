<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

final readonly class AppLinkSuggestion
{
    /**
     * @param list<AppLinkCandidate> $candidates
     */
    public function __construct(
        public array $candidates,
        public string $environment,
        public string $siteName,
        public string $siteUuid,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(AppLinkCandidate::fromPayload(...), Fields::optionalObjects($payload, 'candidates') ?? []),
            Fields::string($payload, 'environment'),
            Fields::string($payload, 'siteName'),
            Fields::string($payload, 'siteUuid'),
        );
    }
}
