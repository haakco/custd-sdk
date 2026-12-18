<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Per-item failure recorded during a bulk file import. */
final readonly class BulkImportFileFailure
{
    public function __construct(
        public string $idempotencyKey,
        public string $message,
    ) {
    }
}
