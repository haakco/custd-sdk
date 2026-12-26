<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * One private file stored in memory by FakeCustd.
 */
final class FakeStoredFile
{
    /**
     * @param array<string, mixed> $record
     */
    public function __construct(
        public array $record,
        public string $bytes,
        public ?string $idempotencyKey = null,
    ) {
    }
}
