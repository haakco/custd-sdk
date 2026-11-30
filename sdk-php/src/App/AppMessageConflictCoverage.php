<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** Open conflicts of one kind: timestamp_mismatch, direction_mismatch, ambiguous_export_match or unplaced. */
final readonly class AppMessageConflictCoverage
{
    public function __construct(
        public string $kind,
        public int $open,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::string($payload, 'kind'), Fields::integer($payload, 'open'));
    }
}
