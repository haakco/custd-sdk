<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

final readonly class AppLinkSuggestionsResponse
{
    /**
     * @param list<AppLinkSuggestion> $suggestions
     */
    public function __construct(
        public array $suggestions,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(AppLinkSuggestion::fromPayload(...), Fields::optionalObjects($payload, 'suggestions') ?? []),
        );
    }
}
