<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDomainMoveList holds a domain's move workflows, newest first. */
final readonly class SiteDomainMoveList
{
    /** @param list<SiteDomainMove> $moves */
    public function __construct(public array $moves)
    {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(array_map(
            SiteDomainMove::fromPayload(...),
            Fields::optionalObjects($payload, 'moves') ?? [],
        ));
    }
}
