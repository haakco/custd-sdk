<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Counts erased during support account erasure. */
final readonly class ErasureSummary
{
    public function __construct(
        public string $deskUuid,
        public string $accountUuid,
        public int $erasedTickets,
        public int $deletedFiles,
        public int $deletedInboundMessages,
        public int $invalidatedExports,
        public ?string $environmentUuid = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'deskUuid'),
            Fields::string($payload, 'accountUuid'),
            Fields::integer($payload, 'erasedTickets'),
            Fields::integer($payload, 'deletedFiles'),
            Fields::integer($payload, 'deletedInboundMessages'),
            Fields::integer($payload, 'invalidatedExports'),
            Fields::optionalString($payload, 'environmentUuid'),
        );
    }
}
