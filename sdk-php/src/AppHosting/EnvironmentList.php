<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The company's project environments that have an app. */
final readonly class EnvironmentList
{
    /** @param list<EnvironmentSummary> $environments */
    public function __construct(public array $environments)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(EnvironmentSummary::fromPayload(...), Fields::optionalObjects($payload, 'environments') ?? []));
    }
}
