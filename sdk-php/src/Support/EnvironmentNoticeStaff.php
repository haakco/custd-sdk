<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Per-app notice staff UUIDs for one connected environment. */
final readonly class EnvironmentNoticeStaff
{
    /** @param list<string> $staffUserUuids */
    public function __construct(
        public string $environmentUuid,
        public array $staffUserUuids,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'environmentUuid'),
            Fields::strings($payload, 'staffUserUuids'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        return [
            'environmentUuid' => $this->environmentUuid,
            'staffUserUuids' => $this->staffUserUuids,
        ];
    }
}
