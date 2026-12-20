<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** One item queued for resumable bulk file import. */
final readonly class BulkImportFileItem
{
    public function __construct(
        public string $idempotencyKey,
        public string $bytes,
        public ?string $profile = null,
        public ?string $filename = null,
        public ?string $declaredContentType = null,
        public ?string $contentSha256 = null,
    ) {
    }
}
