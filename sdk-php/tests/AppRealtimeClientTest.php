<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\AppRealtimeChange;
use HaakCo\Custd\Admin\App\AppRealtimeGrantRequest;
use HaakCo\Custd\Admin\App\AppRealtimePublishBatch;
use HaakCo\Custd\Admin\App\AppRealtimeState;
use HaakCo\Custd\Admin\AppClient;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Replays contract-fixtures/app-realtime.json through the app realtime server calls. */
final class AppRealtimeClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed, timeout: ?float}> */
    private array $calls = [];

    public function testPublishesChangesCreatesGrantsAndReadsLiveAndIdleStatus(): void
    {
        $published = $this->client(202, self::fixture('publishResult'))
            ->adminApps()
            ->publishRealtimeChanges('done when', new AppRealtimePublishBatch([
                new AppRealtimeChange('run.42', 1),
            ]));
        $grant = $this->client(200, self::fixture('grant'))
            ->adminApps()
            ->createRealtimeGrant('done-when', new AppRealtimeGrantRequest(['run.42'], 300));
        $live = $this->client(200, self::fixture('statusLive'))
            ->adminApps()
            ->getRealtimeStatus('done-when');
        $idle = $this->client(200, self::fixture('statusIdle'))
            ->adminApps()
            ->getRealtimeStatus('done-when');

        self::assertSame(1, $published->accepted);
        self::assertSame('v1.eyJjaGFubmVscyI6WyJydW4uNDIiXX0.c2lnbmF0dXJl', $grant->token);
        self::assertSame('2026-12-15T18:00:00Z', $grant->expiresAt);

        self::assertSame(AppRealtimeState::LIVE, $live->state);
        self::assertSame('2026-12-15T17:55:00Z', $live->lastPublishedAt);
        self::assertSame(120, $live->accepted->lastHour);
        self::assertSame(940, $live->accepted->last24Hours);
        self::assertSame(2, $live->rateLimited->last24Hours);
        self::assertSame(14, $live->connections);
        self::assertSame(28, $live->subscriptions);
        self::assertSame(100, $live->limits->changesPerBatch);
        self::assertSame(900, $live->limits->maxGrantTtlSeconds);
        self::assertSame(1000, $live->limits->maxChannelSubscriptions);

        self::assertSame(AppRealtimeState::IDLE, $idle->state);
        self::assertNull($idle->lastPublishedAt);

        $realtime = self::BASE . '/api/v1/realtime/environments';
        self::assertSame([
            "POST {$realtime}/done%20when/changes",
            "POST {$realtime}/done-when/grants",
            "GET {$realtime}/done-when/status",
            "GET {$realtime}/done-when/status",
        ], array_column($this->calls, 'route'));
        self::assertSame([
            ['changes' => [['channel' => 'run.42', 'revision' => 1]]],
            ['channels' => ['run.42'], 'ttlSeconds' => 300],
            null,
            null,
        ], array_column($this->calls, 'body'));
        self::assertSame([
            AppClient::APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_SECONDS,
            null,
            null,
            null,
        ], array_column($this->calls, 'timeout'));
    }

    public function testPublishAppliesShortDefaultTimeoutAndAllowsOverride(): void
    {
        self::assertSame(2.0, AppClient::APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_SECONDS);

        $batch = new AppRealtimePublishBatch([new AppRealtimeChange('run.42', 1)]);
        $this->client(202, self::fixture('publishResult'))
            ->adminApps()
            ->publishRealtimeChanges('done-when', $batch);
        $this->client(202, self::fixture('publishResult'))
            ->app()
            ->realtime()
            ->publishChanges('done-when', $batch);
        $this->client(202, self::fixture('publishResult'))
            ->adminApps()
            ->publishRealtimeChanges('done-when', $batch, 0.5);

        self::assertSame([2.0, 2.0, 0.5], array_column($this->calls, 'timeout'));
    }

    private function client(int $status, ?string $body): CustdClient
    {
        $transport = function (
            string $method,
            string $url,
            mixed $sent,
            string $token = '',
            array $headers = [],
            ?float $timeout = null,
        ) use ($status, $body): array {
            unset($token, $headers);
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent, 'timeout' => $timeout];

            return ['status' => $status, 'headers' => ['content-type' => 'application/json'], 'body' => $body ?? ''];
        };

        return new CustdClient(self::BASE, 'app-server-token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): string
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/app-realtime.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);
        self::assertArrayHasKey($key, $decoded);

        return json_encode($decoded[$key], JSON_THROW_ON_ERROR);
    }
}
