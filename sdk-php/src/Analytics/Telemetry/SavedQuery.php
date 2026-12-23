<?php

declare(strict_types=1);

namespace HaakCo\Custd\Analytics\Telemetry;

use HaakCo\Custd\Fields;

/** One saved investigation query; signalKind is a SavedQuerySignal value. */
final readonly class SavedQuery
{
    /** @param array<string, mixed> $filter */
    public function __construct(
        public string $queryUuid,
        public string $queryName,
        public string $signalKind,
        public array $filter,
        public string $createdAt,
        public string $updatedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'queryUuid'),
            Fields::string($payload, 'queryName'),
            Fields::string($payload, 'signalKind'),
            get_object_vars(Fields::object($payload, 'filter')),
            Fields::string($payload, 'createdAt'),
            Fields::string($payload, 'updatedAt'),
        );
    }
}
