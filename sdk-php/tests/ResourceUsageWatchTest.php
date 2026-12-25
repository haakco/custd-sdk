<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Analytics\Telemetry\System;
use HaakCo\Custd\Analytics\Telemetry\SystemKind;
use HaakCo\Custd\Analytics\Telemetry\SystemLive;
use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\ResourceUsage\Limits;
use HaakCo\Custd\ResourceUsage\Live;
use HaakCo\Custd\ResourceUsage\Part;
use HaakCo\Custd\ResourceUsage\Point;
use HaakCo\Custd\ResourceUsage\Range;
use HaakCo\Custd\ResourceUsage\Source;
use HaakCo\Custd\ResourceUsage\State;
use HaakCo\Custd\ResourceUsage\Watch;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Watching live usage: when it reads again, how it stops and what it does with a failed read. */
final class ResourceUsageWatchTest extends TestCase
{
    /** @return iterable<string, array{string, int, int}> */
    public static function delays(): iterable
    {
        yield 'waits for the next sample' => ['2026-12-25T10:00:09Z', 15, 9500];
        yield 'a fraction with nanoseconds' => ['2026-12-25T10:00:09.000000001Z', 15, 9500];
        yield 'a sample time that passed' => ['2026-12-25T09:00:00Z', 15, 15000];
        yield 'a sample time too far ahead' => ['2026-12-25T11:00:00Z', 15, 15000];
        yield 'no sample time' => ['', 15, 15000];
        yield 'an unreadable sample time' => ['soon', 15, 15000];
        yield 'no interval never makes a tight loop' => ['2026-12-25T10:00:00Z', 0, 5000];
    }

    #[DataProvider('delays')]
    public function testTheWaitFollowsTheNextSample(string $nextSampleAt, int $interval, int $want): void
    {
        self::assertSame($want, Watch::delayMs(self::live($nextSampleAt, $interval), new \DateTimeImmutable('2026-12-25T10:00:00Z')));
    }

    public function testItReadsUntilItIsStopped(): void
    {
        $slept = [];
        $stopped = false;
        $sleeper = static function (int $delayMs) use (&$slept, &$stopped): void {
            $slept[] = $delayMs;
            $stopped = array_sum($slept) >= 12_000;
        };
        $readings = iterator_to_array(Watch::live(
            static fn (): Live => self::live('', 10),
            stopped: static function () use (&$stopped): bool {
                return $stopped;
            },
            sleeper: $sleeper,
        ), false);

        self::assertCount(2, $readings);
        self::assertSame(12_000, array_sum($slept));
        self::assertLessThanOrEqual(1000, max($slept), 'a long sleep would delay a stop');
    }

    public function testAnOwnSystemIsFollowedByItsUsage(): void
    {
        $slept = 0;
        $system = new System('system-1', SystemKind::HOST, '2026-12-25T10:00:00Z', 'web-1', State::MEASURED);
        $watch = Watch::live(
            static fn (): SystemLive => new SystemLive($system, self::live('', 30)),
            sleeper: static function (int $delayMs) use (&$slept): void {
                $slept += $delayMs;
            },
        );

        self::assertSame('web-1', $watch->current()->system->name);
        $watch->next();
        self::assertSame(30_000, $slept);
    }

    public function testAFailedReadIsThrownWhenNothingHandlesIt(): void
    {
        $this->expectExceptionMessage('hosting unavailable');
        Watch::live(static fn (): Live => throw new \RuntimeException('hosting unavailable'))->current();
    }

    public function testAFailedReadIsReportedAndTheWatchGoesOn(): void
    {
        $slept = 0;
        $reads = 0;
        $errors = [];
        $watch = Watch::live(
            static function () use (&$reads): Live {
                $reads++;

                return $reads === 1 ? throw new \RuntimeException('hosting unavailable') : self::live('', 10);
            },
            onError: static function (\Throwable $error) use (&$errors): void {
                $errors[] = $error->getMessage();
            },
            sleeper: static function (int $delayMs) use (&$slept): void {
                $slept += $delayMs;
            },
        );

        self::assertSame(10, $watch->current()->intervalSeconds);
        self::assertSame(['hosting unavailable'], $errors);
        self::assertSame(15_000, $slept);
    }

    public function testAMissingReadingIsApartFromZero(): void
    {
        $urls = [];
        $part = '{"key":"total","label":"Total","kind":"total","state":"partial","current":{"time":"2026-12-25T10:00:00Z","cpuCores":0},"limits":{}}';
        $transport = static function (string $method, string $url) use (&$urls, $part): array {
            $urls[] = $url;
            $body = '{"source":"hosted_app","range":"7d","start":"2026-12-18T10:00:00Z","end":"2026-12-25T10:00:00Z",'
                . '"stepSeconds":600,"total":' . $part . ',"parts":null,"events":null}';

            return ['status' => 200, 'body' => $body, 'headers' => []];
        };
        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);
        $report = $client->appHosting()->usage(new Environment('acme', 'env-1'), Range::WEEK);

        self::assertSame(['http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1/usage?range=7d'], $urls);
        self::assertSame(0.0, $report->total->current->cpuCores);
        self::assertNull($report->total->current->memoryBytes);
        self::assertSame([], $report->parts);
    }

    private static function live(string $nextSampleAt, int $intervalSeconds): Live
    {
        $total = new Part(
            current: new Point('2026-12-25T10:00:00Z'),
            key: 'total',
            kind: 'total',
            label: 'Total',
            limits: new Limits(),
            state: State::MEASURED,
        );

        return new Live($intervalSeconds, $nextSampleAt, [], [], Source::OWN_SYSTEM, State::MEASURED, $total);
    }
}
