<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/** For tests only: it forgets every result when the process stops, and other servers of your app cannot see it. */
final class MemoryResultStore implements ResultStore
{
    /** @var array<string, string> */
    private array $answers = [];

    public function find(string $repeatKey): ?string
    {
        return $this->answers[$repeatKey] ?? null;
    }

    public function save(string $repeatKey, string $answer): void
    {
        $this->answers[$repeatKey] ??= $answer;
    }
}
