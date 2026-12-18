<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** One idempotency key that matched an existing active file. */
final readonly class IdempotencyFileMatch
{
    public function __construct(
        public string $idempotencyKey,
        public FileRecord $file,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'idempotencyKey'),
            FileRecord::fromPayload(Fields::object($payload, 'file')),
        );
    }
}
