<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Optional parameters for uploading a private file. */
final readonly class UploadFileOptions
{
    public function __construct(
        public ?string $profile = null,
        public ?string $filename = null,
        public ?string $declaredContentType = null,
        public ?string $idempotencyKey = null,
        public ?string $contentSha256 = null,
    ) {
    }
}
