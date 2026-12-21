<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\SiteDomain;

use HaakCo\Custd\Fields;

/** SiteDomainMoveStep records one propagation milestone with completion time and optional TTL countdown. */
final readonly class SiteDomainMoveStep
{
    public function __construct(
        public string $key,
        public string $label,
        public bool $done,
        public ?string $completedAt = null,
        public ?int $ttlRemainingSeconds = null,
        public ?string $detail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'key'),
            Fields::string($payload, 'label'),
            Fields::boolean($payload, 'done'),
            Fields::optionalString($payload, 'completedAt'),
            Fields::optionalInteger($payload, 'ttlRemainingSeconds'),
            Fields::optionalString($payload, 'detail'),
        );
    }
}
