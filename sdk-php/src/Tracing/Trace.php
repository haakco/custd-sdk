<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** One running request or queued job. It counts every query and holds the longest ones. */
final class Trace
{
    /** One of the 64 spans is the request itself. */
    private const MAX_QUERY_SPANS = 63;

    private int $queryCount = 0;

    private int $queryNs = 0;

    private bool $hasReportedError = false;

    /** @var \SplMinHeap<array{int, int, Query}> Length and order first, so the shortest and then the earliest is on top. */
    private \SplMinHeap $longest;

    public function __construct(
        public readonly TraceIds $ids,
        public readonly ?string $parentSpanId,
        public readonly bool $isSampled,
        public readonly int $startNs,
    ) {
        $this->longest = new \SplMinHeap();
    }

    public function add(Query $query): void
    {
        $this->queryCount++;
        $this->queryNs += $query->durationNs;
        if (count($this->longest) >= self::MAX_QUERY_SPANS) {
            if ($query->durationNs <= $this->longest->top()[0]) {
                return;
            }
            $this->longest->extract();
        }
        $this->longest->insert([$query->durationNs, $this->queryCount, $query]);
    }

    /** An application can report an error and still answer well. */
    public function markErrorReported(): void
    {
        $this->hasReportedError = true;
    }

    public function hasReportedError(): bool
    {
        return $this->hasReportedError;
    }

    public function queryCount(): int
    {
        return $this->queryCount;
    }

    public function queryDurationMs(): float
    {
        return round($this->queryNs / 1_000_000, 1);
    }

    /** @return list<Query> in the order they ran */
    public function longestQueries(): array
    {
        $held = iterator_to_array(clone $this->longest, false);
        usort($held, static fn (array $a, array $b): int => $a[1] <=> $b[1]);

        return array_column($held, 2);
    }
}
