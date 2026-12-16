<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

final readonly class ProcessingMergeResult
{
    public function __construct(
        public string $mergedText,
        public bool $hasConflicts,
        public int $conflictCount,
        public ProcessingMergeStats $stats,
        public ?string $conflictDetails = null,
    ) {
    }
}
