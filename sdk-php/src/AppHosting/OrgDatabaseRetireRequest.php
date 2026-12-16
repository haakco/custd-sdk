<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

/** Request to retire one organisation database with retention days. confirm must be true. */
final readonly class OrgDatabaseRetireRequest
{
    public function __construct(
        public bool $confirm,
        public ?int $retainDays = null,
    ) {
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['confirm' => $this->confirm];
        if ($this->retainDays !== null && $this->retainDays > 0) {
            $payload['retainDays'] = $this->retainDays;
        }

        return $payload;
    }
}
