<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** The app's own domains, oldest first. */
final readonly class DomainList
{
    /** @param list<Domain> $domains */
    public function __construct(public array $domains)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(Domain::fromPayload(...), Fields::optionalObjects($payload, 'domains') ?? []));
    }
}
