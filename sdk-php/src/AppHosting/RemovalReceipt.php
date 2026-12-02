<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * What a removal's caller keeps once Hosting accepted it: a reference to quote, when deleting the environment was
 * approved, and until when backups can still restore the data. After dataRecoverableUntil nothing of it remains.
 */
final readonly class RemovalReceipt
{
    public function __construct(
        public string $reference,
        public ?string $deletionApprovedAt = null,
        public ?string $dataRecoverableUntil = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'reference'),
            Fields::optionalString($payload, 'deletionApprovedAt'),
            Fields::optionalString($payload, 'dataRecoverableUntil'),
        );
    }
}
