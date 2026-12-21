<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

final readonly class ErrorIssueExportListResponse
{
    /**
     * @param list<ErrorIssueExport> $exports
     */
    public function __construct(
        public array $exports,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(ErrorIssueExport::fromPayload(...), Fields::optionalObjects($payload, 'exports') ?? []),
        );
    }
}
