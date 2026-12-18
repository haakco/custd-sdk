<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Binary file download or archive export response. */
final readonly class FileDownload
{
    /**
     * @param array<string, string> $headers Lowercased response headers.
     */
    public function __construct(
        public string $bytes,
        public string $contentType,
        public int $status,
        public array $headers,
    ) {
    }
}
