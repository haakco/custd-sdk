<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\DatabaseRestoreRequest;
use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\AppHosting\LogHistoryQuery;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** A removal names the environment it removes, and the status it answers carries the receipt. */
final class AppHostingRemovalTest extends TestCase
{
    public function testRemoveSendsTheConfirmationAndReadsTheReceipt(): void
    {
        $urls = [];
        $body = '{"state":"removing","declaredRevision":1,"appliedRevision":1,"attempts":0,"deployPending":false,'
            .'"removalRequested":true,"running":false,'
            .'"removal":{"reference":"ref-1","dataRecoverableUntil":"2027-01-01T00:00:00Z"}}';
        $transport = static function (string $method, string $url) use (&$urls, $body): array {
            $urls[] = $url;

            return ['status' => 202, 'body' => $body, 'headers' => []];
        };
        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);
        $env = new Environment('acme', 'env-1');

        try {
            $client->appHosting()->remove($env, ' ');
            self::fail('remove accepted an empty confirmation');
        } catch (\InvalidArgumentException) {
        }
        $status = $client->appHosting()->remove($env, 'env-1');

        self::assertSame(['http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1?confirm=env-1'], $urls);
        self::assertNotNull($status->removal);
        self::assertSame('ref-1', $status->removal->reference);
        self::assertSame('2027-01-01T00:00:00Z', $status->removal->dataRecoverableUntil);
    }

    public function testLogHistoryDatabaseRestoreAndSchedules(): void
    {
        $calls = [];
        $responses = [
            '{"start":"2026-12-08T10:00:00Z","end":"2026-12-08T11:00:00Z","entries":[],"excludedEntries":2,"readable":true,"truncated":false}',
            '{"id":"res-1","status":"queued","phase":"pending","isOpen":true,"holdsWriters":false}',
            '{"id":"res-1","status":"succeeded","phase":"done","isOpen":false,"holdsWriters":false}',
            '{"source":"cluster","jobs":[],"runs":[]}',
            '{"source":"cluster","output":"ok","name":"run-1"}',
            '',
            '',
            '{"scheduleKey":"cleanup","runToken":"tok-1","runName":"cleanup-1","message":"queued"}',
        ];
        $transport = static function (string $method, string $url, mixed $body = null) use (&$calls, &$responses): array {
            $calls[] = [$method, $url, $body];
            $next = array_shift($responses) ?? '{}';

            return ['status' => $next === '' ? 204 : 200, 'body' => $next, 'headers' => []];
        };
        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);
        $env = new Environment('acme', 'env-1');

        try {
            $client->appHosting()->requestDatabaseRestore($env, new DatabaseRestoreRequest(' ', true));
            self::fail('requestDatabaseRestore accepted an empty export id');
        } catch (\InvalidArgumentException) {
        }
        try {
            $client->appHosting()->databaseRestore($env, ' ');
            self::fail('databaseRestore accepted an empty restore id');
        } catch (\InvalidArgumentException) {
        }
        try {
            $client->appHosting()->scheduleRunLog($env, ' ');
            self::fail('scheduleRunLog accepted an empty run name');
        } catch (\InvalidArgumentException) {
        }
        try {
            $client->appHosting()->pauseSchedule($env, ' ');
            self::fail('pauseSchedule accepted an empty key');
        } catch (\InvalidArgumentException) {
        }

        $history = $client->appHosting()->logHistory($env, new LogHistoryQuery('2026-12-08T10:00:00Z', '2026-12-08T11:00:00Z', 50));
        self::assertTrue($history->readable);
        self::assertSame(2, $history->excludedEntries);

        $restore = $client->appHosting()->requestDatabaseRestore($env, new DatabaseRestoreRequest('exp-1', true));
        self::assertSame('res-1', $restore->id);
        $fetchedRestore = $client->appHosting()->databaseRestore($env, 'res-1');
        self::assertSame('succeeded', $fetchedRestore->status);
        $schedules = $client->appHosting()->schedules($env);
        self::assertSame('cluster', $schedules->source);
        $runLog = $client->appHosting()->scheduleRunLog($env, 'run-1');
        self::assertSame('ok', $runLog->output);
        $client->appHosting()->pauseSchedule($env, 'cleanup');
        $client->appHosting()->resumeSchedule($env, 'cleanup');
        $accepted = $client->appHosting()->runScheduleNow($env, 'cleanup');
        self::assertSame('cleanup-1', $accepted->runName);

        $base = 'http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1';
        self::assertSame([
            ['GET', "{$base}/log-history?start=2026-12-08T10%3A00%3A00Z&end=2026-12-08T11%3A00%3A00Z&limit=50", null],
            ['POST', "{$base}/database-restores", ['exportId' => 'exp-1', 'confirm' => true]],
            ['GET', "{$base}/database-restores/res-1", null],
            ['GET', "{$base}/schedules", null],
            ['GET', "{$base}/schedules/runs/run-1/log", null],
            ['POST', "{$base}/schedules/cleanup/pause", null],
            ['POST', "{$base}/schedules/cleanup/resume", null],
            ['POST', "{$base}/schedules/cleanup/run", null],
        ], $calls);
    }
}
