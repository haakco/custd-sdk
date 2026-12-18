<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

/** Summary of a resumable bulk file import run. */
final readonly class BulkImportResult
{
    /**
     * @param list<FileRecord> $uploaded
     * @param list<IdempotencyFileMatch> $skipped
     * @param list<BulkImportFileFailure> $failed
     */
    public function __construct(
        public array $uploaded,
        public array $skipped,
        public array $failed,
    ) {
    }
}
