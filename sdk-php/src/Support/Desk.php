<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One company-owned support desk. */
final readonly class Desk
{
    /** @param list<HeldReason> $heldReasons */
    public function __construct(
        public string $deskUuid,
        public string $name,
        public bool $enabled,
        public int $retentionDays,
        public int $autoResolveDays,
        public int $autoCloseDays,
        public ?int $reminderHours,
        public string $createdAt,
        public string $updatedAt,
        public int $heldCount = 0,
        public array $heldReasons = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'deskUuid'),
            Fields::string($payload, 'name'),
            Fields::boolean($payload, 'enabled'),
            Fields::integer($payload, 'retentionDays'),
            Fields::integer($payload, 'autoResolveDays'),
            Fields::integer($payload, 'autoCloseDays'),
            Fields::optionalInteger($payload, 'reminderHours'),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalInteger($payload, 'heldCount') ?? 0,
            array_map(HeldReason::fromPayload(...), Fields::optionalObjects($payload, 'heldReasons') ?? []),
        );
    }
}
