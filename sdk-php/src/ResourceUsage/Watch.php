<?php

declare(strict_types=1);

namespace HaakCo\Custd\ResourceUsage;

use HaakCo\Custd\Analytics\Telemetry\SystemLive;

/** Watches what a hosted app or a client's own system uses right now. */
final class Watch
{
    /** Keeps an answer without a usable interval from becoming a tight loop. */
    private const MIN_INTERVAL_MS = 5_000;

    /** The wait after a read that failed before any reading arrived. */
    private const FIRST_INTERVAL_MS = 15_000;

    /** Gives a sample time to arrive before it is asked for. */
    private const SETTLE_MS = 500;

    /** The longest single sleep, so that a stop is noticed within a second. */
    private const SLEEP_MS = 1_000;

    /**
     * Reads live usage now and again each time a new sample is due, until `$stopped` answers true or the loop is left:
     *
     *     foreach (Watch::live(fn () => $client->appHosting()->usageLive($environment)) as $live) { … }
     *
     * To watch one of a client's own systems, read `analyticsReads()->telemetrySystemLive()` instead.
     *
     * @template T of Live|SystemLive
     * @param callable(): T $read
     * @param (callable(): bool)|null $stopped Asked before each read and every second while it waits.
     * @param (callable(\Throwable): void)|null $onError Receives a failed read; the watch then goes on after one
     *                                                   interval. Without it, a failed read throws.
     * @param (callable(int): void)|null $sleeper Sleeps this many milliseconds, in place of `usleep`.
     * @return \Generator<int, T, mixed, void>
     */
    public static function live(
        callable $read,
        ?callable $stopped = null,
        ?callable $onError = null,
        ?callable $sleeper = null,
    ): \Generator {
        $sleeper ??= static fn (int $delayMs) => usleep($delayMs * 1_000);
        $intervalMs = self::FIRST_INTERVAL_MS;
        while ($stopped === null || !$stopped()) {
            $reading = null;
            $delayMs = $intervalMs;
            try {
                $reading = $read();
                $live = $reading instanceof SystemLive ? $reading->usage : $reading;
                $intervalMs = self::intervalMs($live);
                $delayMs = self::delayMs($live, new \DateTimeImmutable());
            } catch (\Throwable $error) {
                if ($onError === null) {
                    throw $error;
                }
                $onError($error);
            }
            if ($reading !== null) {
                yield $reading;
            }
            self::pause($delayMs, $stopped, $sleeper);
        }
    }

    /**
     * Waits in short sleeps, and returns early once `$stopped` answers true.
     *
     * @param (callable(): bool)|null $stopped
     * @param callable(int): void $sleeper
     */
    private static function pause(int $delayMs, ?callable $stopped, callable $sleeper): void
    {
        for (; $delayMs > 0; $delayMs -= self::SLEEP_MS) {
            if ($stopped !== null && $stopped()) {
                return;
            }
            $sleeper(min($delayMs, self::SLEEP_MS));
        }
    }

    /** Milliseconds until the next sample, or one interval when the clocks disagree. */
    public static function delayMs(Live $live, \DateTimeInterface $now): int
    {
        $intervalMs = self::intervalMs($live);
        if ($live->nextSampleAt === '') {
            return $intervalMs;
        }
        try {
            $next = new \DateTimeImmutable($live->nextSampleAt);
        } catch (\Exception) {
            return $intervalMs;
        }
        $waitMs = self::milliseconds($next) - self::milliseconds($now);

        return $waitMs > 0 && $waitMs <= $intervalMs ? $waitMs + self::SETTLE_MS : $intervalMs;
    }

    private static function intervalMs(Live $live): int
    {
        return max($live->intervalSeconds * 1_000, self::MIN_INTERVAL_MS);
    }

    private static function milliseconds(\DateTimeInterface $time): int
    {
        return (int) $time->format('Uv');
    }
}
