<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Configuration and per-app notice staff overrides for a support desk. */
final readonly class DeskSettings
{
    /** @param list<EnvironmentNoticeStaff> $environmentNoticeStaff */
    public function __construct(
        public Desk $desk,
        public array $environmentNoticeStaff,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Desk::fromPayload(Fields::object($payload, 'desk')),
            array_map(
                EnvironmentNoticeStaff::fromPayload(...),
                Fields::optionalObjects($payload, 'environmentNoticeStaff') ?? [],
            ),
        );
    }
}
