<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/**
 * Remembers what a finished step answered, so a call that Custd repeats does no work twice. Keep it in your app's
 * database, in one table with the repeat key as its primary key. A result is needed until its run is finished.
 */
interface ResultStore
{
    /** The saved answer, or null when there is none. */
    public function find(string $repeatKey): ?string;

    /** Keeps the answer, which is JSON text. When the key already has one, keeps the first and does not throw. */
    public function save(string $repeatKey, string $answer): void;
}
