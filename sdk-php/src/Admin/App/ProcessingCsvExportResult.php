<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

/**
 * Exported CSV text and response content type.
 */
final readonly class ProcessingCsvExportResult
{
    public function __construct(
        public string $contentType,
        public string $csv,
    ) {
    }
}
