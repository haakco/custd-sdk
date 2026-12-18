<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Optional parameters for replacing a private file's content. */
final readonly class ReplaceFileContentOptions
{
    public function __construct(
        public ?string $filename = null,
        public ?string $declaredContentType = null,
        public ?string $contentSha256 = null,
    ) {
    }
}
