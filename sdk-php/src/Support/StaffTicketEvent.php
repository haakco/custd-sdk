<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One immutable history ledger event on a support ticket. */
final readonly class StaffTicketEvent
{
    /** @param array<string, mixed> $details */
    public function __construct(
        public string $eventUuid,
        public string $eventType,
        public string $actorKind,
        public string $actorId,
        public string $actorName,
        public string $createdAt,
        public array $details = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $rawDetails = Fields::optionalObject($payload, 'details');
        /** @var array<string, mixed> $details */
        $details = $rawDetails !== null ? get_object_vars($rawDetails) : [];

        return new self(
            Fields::string($payload, 'eventUuid'),
            Fields::string($payload, 'eventType'),
            Fields::string($payload, 'actorKind'),
            Fields::string($payload, 'actorId'),
            Fields::string($payload, 'actorName'),
            Fields::string($payload, 'createdAt'),
            $details,
        );
    }
}
