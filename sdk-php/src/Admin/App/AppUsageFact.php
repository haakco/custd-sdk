<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * AppUsageFact is one usage quantity the app measured. sequence is the app's own increasing id for it, such as its
 * outbox row id; sending it again with the same values is a duplicate. The meter is shown as app.<slug>.<meter> and
 * keeps the unit of its first fact. occurredAt is an RFC 3339 timestamp.
 */
final readonly class AppUsageFact
{
    public function __construct(
        public int $sequence,
        public string $meter,
        public string $unit,
        public int $quantity,
        public string $occurredAt,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'sequence' => $this->sequence,
            'meter' => $this->meter,
            'unit' => $this->unit,
            'quantity' => $this->quantity,
            'occurredAt' => $this->occurredAt,
        ];
    }
}
