<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Operations;

use HaakCo\Custd\Fields;

/** An approved erasure: the store stays stopped until the worker erases it at or after eraseAfter. */
final readonly class DirectoryStoreEraseApproval
{
    public function __construct(
        public string $ref,
        public string $state,
        public string $eraseAfter,
        public string $approvedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'ref'),
            Fields::string($payload, 'state'),
            Fields::string($payload, 'eraseAfter'),
            Fields::string($payload, 'approvedAt'),
        );
    }
}
