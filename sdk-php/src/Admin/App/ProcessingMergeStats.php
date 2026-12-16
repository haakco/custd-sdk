<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

final readonly class ProcessingMergeStats
{
    public function __construct(
        public int $totalLines,
        public int $unchangedLines,
        public int $userEditedLines,
        public int $newResultLines,
        public int $conflictLines,
    ) {
    }
}
