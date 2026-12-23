<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\ErrorIssue;

use HaakCo\Custd\Fields;

/** The active releases whose commit indexes must be retained. */
final readonly class ReleaseRetentionHorizon
{
    /** @param list<ReleaseCommitSummary> $releases */
    public function __construct(
        public array $releases,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            array_map(ReleaseCommitSummary::fromPayload(...), Fields::objects($payload, 'releases')),
        );
    }
}
