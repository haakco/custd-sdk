<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Backup state of one hosted database. */
final readonly class DatabaseBackup
{
    public function __construct(
        public string $state,
        public ?string $lastSuccessAt = null,
        public ?string $detail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'state'),
            Fields::optionalString($payload, 'lastSuccessAt'),
            Fields::optionalString($payload, 'detail'),
        );
    }
}
