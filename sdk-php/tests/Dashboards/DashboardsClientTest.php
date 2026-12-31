<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Dashboards;

use HaakCo\Custd\Analytics\Telemetry\LogFilter;
use HaakCo\Custd\Analytics\Telemetry\MetricAggregate;
use HaakCo\Custd\Analytics\Telemetry\MetricLabelMatch;
use HaakCo\Custd\Analytics\Telemetry\MetricQuery;
use HaakCo\Custd\Analytics\Telemetry\Route;
use HaakCo\Custd\Analytics\Telemetry\RuntimeHealthLookup;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Dashboards\CreatedDashboardShare;
use HaakCo\Custd\Dashboards\DashboardShare;
use PHPUnit\Framework\TestCase;

final class DashboardsClientTest extends TestCase
{
    public function testCreatedDashboardShareRedactsTokenInDebugInfo(): void
    {
        $created = new CreatedDashboardShare(
            share: new DashboardShare(
                allowRangeChange: false,
                createdAt: '2026-12-31T00:00:00Z',
                dashboardUuid: 'dash-1',
                label: 'Status',
                lockedVariables: [],
                tokenPrefix: 'dsh_abc',
                uuid: 'share-1',
            ),
            token: 'dsh_super_secret_token',
        );

        $debug = $created->__debugInfo();
        $this->assertNotSame('dsh_super_secret_token', $debug['token']);
    }

    public function testPublicShareHeaderAndStage4TelemetryContracts(): void
    {
        $calls = [];
        $answers = [
            '{"dashboard":{"panels":[],"uuid":"dash-1","slug":"ops","title":"Ops","description":"","folder":"","tags":[],"visibility":"company","isBuiltin":false,"defaultRange":"6h","refreshSeconds":30,"variables":[],"version":1,"createdAt":"2026-12-31T00:00:00Z","updatedAt":"2026-12-31T00:00:00Z"},"policy":{"lockedVariables":{"service":"api"},"allowRangeChange":false}}',
            '{"defaultDays":30,"effectiveLogsDays":90,"effectiveTracesDays":90,"enforcementEnabled":true,"legalHold":false,"activeAllowances":[],"upgradeOffers":[]}',
            '{"data":{"metric":"http.server.duration","kind":"gauge","aggregate":"p95","start":"2026-12-31T00:00:00Z","end":"2026-12-31T01:00:00Z","stepSeconds":60,"omittedLines":0,"lastObservedAt":"2026-12-31T00:59:00Z","lines":[]},"count":0,"hasMore":false,"source":"postgres_raw"}',
            '{"data":[],"count":0,"hasMore":false,"source":"postgres_raw"}',
            '{"routes":[{"serviceName":"api","route":"/api/v1/dashboards","telemetryCoverage":"full","requestCount":42,"serverErrors":0,"slowRequests":1}]}',
        ];

        $transport = static function (string $method, string $url, array|string|null $body, string $token, array $headers) use (&$calls, $answers): array {
            $idx = count($calls);
            $calls[] = ['method' => $method, 'url' => $url, 'token' => $token, 'headers' => $headers, 'body' => $body];

            return ['status' => 200, 'body' => $answers[$idx], 'headers' => ['Content-Type' => 'application/json']];
        };

        $client = new CustdClient('http://localhost:8080', 'secret-bearer', ['admin_http_client' => $transport]);

        $shared = $client->publicReads()->sharedDashboard('dsh_public_tok');
        $this->assertSame('ops', $shared->dashboard->slug);
        $this->assertSame('dsh_public_tok', $calls[0]['headers']['X-Dashboard-Share-Token'] ?? null);
        $this->assertSame('', $calls[0]['token']);

        $retention = $client->adminRetention()->getTelemetryRetention('acme');
        $this->assertSame(90, $retention->effectiveLogsDays);
        $this->assertSame('http://localhost:8080/api/v1/companies/acme/telemetry/retention', $calls[1]['url']);
        $this->assertSame('secret-bearer', $calls[1]['token']);

        $metric = $client->analyticsReads()->queryTelemetryMetric(new MetricQuery(
            metric: 'http.server.duration',
            aggregate: MetricAggregate::P_95,
            filters: [new MetricLabelMatch(label: 'http.route', prefixes: ['/api/'])],
        ));
        $this->assertSame('2026-12-31T00:59:00Z', $metric->data->lastObservedAt);
        $metricSent = json_decode(json_encode($calls[2]['body'], JSON_THROW_ON_ERROR), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('p95', $metricSent['aggregate']);
        $this->assertSame(['/api/'], $metricSent['filters'][0]['prefixes']);

        $client->analyticsReads()->searchTelemetryLogs(new LogFilter(
            attributeIn: ['http.method' => ['GET', 'POST']],
            attributePrefixes: ['http.route' => '/api/'],
            attributes: ['tenant' => 'acme'],
            environment: 'production',
        ));
        $logSent = json_decode(json_encode($calls[3]['body'], JSON_THROW_ON_ERROR), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('production', $logSent['environment']);
        $this->assertSame(['tenant' => 'acme'], $logSent['attributes']);
        $this->assertSame(['http.method' => ['GET', 'POST']], $logSent['attributeIn']);
        $this->assertSame(['http.route' => '/api/'], $logSent['attributePrefixes']);

        $health = $client->analyticsReads()->telemetryRuntimeHealth(new RuntimeHealthLookup(routes: [new Route(route: '/api/v1/dashboards')]));
        $this->assertSame(42, $health->routes[0]->requestCount);
    }
}
