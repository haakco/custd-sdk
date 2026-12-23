<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

final readonly class SourceMapListResponse
{
    /**
     * @param list<SourceMapSummary> $sourceMaps
     */
    public function __construct(
        public array $sourceMaps,
        public bool $truncated = false,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(SourceMapSummary::fromPayload(...), Fields::optionalObjects($payload, 'sourceMaps') ?? []),
            Fields::boolean($payload, 'truncated'),
        );
    }
}
