<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** One valid row of a committed import. */
final readonly class AppUserImportedRow
{
    /** @param array<string, mixed> $values Keyed by field name. */
    public function __construct(
        public int $rowNumber,
        public array $values,
    ) {
    }
}
