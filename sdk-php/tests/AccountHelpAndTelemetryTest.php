<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Analytics\Telemetry\IncidentRequest;
use HaakCo\Custd\Analytics\Telemetry\IncidentContext;
use HaakCo\Custd\Analytics\Telemetry\LogContextRequest;
use HaakCo\Custd\Analytics\Telemetry\LogFilter;
use HaakCo\Custd\Analytics\Telemetry\MetricLabelMatch;
use HaakCo\Custd\Analytics\Telemetry\MetricQuery;
use HaakCo\Custd\Analytics\Telemetry\Route;
use HaakCo\Custd\Analytics\Telemetry\RuntimeHealth;
use HaakCo\Custd\Analytics\Telemetry\RuntimeHealthLookup;
use HaakCo\Custd\Analytics\Telemetry\SavedQueryRequest;
use HaakCo\Custd\Analytics\Telemetry\SavedQuerySignal;
use HaakCo\Custd\Analytics\Telemetry\SystemKind;
use HaakCo\Custd\Analytics\Telemetry\TelemetryCoverage;
use HaakCo\Custd\Analytics\Telemetry\SystemListQuery;
use HaakCo\Custd\Analytics\Telemetry\TraceFilter;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\ResourceUsage\Peaks;
use HaakCo\Custd\ResourceUsage\Range;
use HaakCo\Custd\Support\HelpTicketLinkInput;
use HaakCo\Custd\Support\HelpTicketListQuery;
use HaakCo\Custd\Support\OpenHelpTicketRequest;
use PHPUnit\Framework\TestCase;

/** What the account help, telemetry and role calls put on the wire beyond a plain request. */
final class AccountHelpAndTelemetryTest extends TestCase
{
    private const API = __DIR__ . '/../../contract-fixtures/api/examples/';

    public function testAccountHelpSendsItsFiltersAndAnOptionalIdempotencyKey(): void
    {
        $help = self::client($calls, ['listAccountHelpTickets', 'openAccountHelpTicket', 'openAccountHelpTicket'])->accountHelp();
        $help->listTickets(new HelpTicketListQuery('closed', 10, 'next'));
        $help->openTicket(new OpenHelpTicketRequest('Subject', 'Text'));
        $help->openTicket(new OpenHelpTicketRequest('Subject', 'Text', [new HelpTicketLinkInput('app', 'a-1', 'https://a.example')]), 'idem-1');

        self::assertStringEndsWith('/api/v1/account/help/tickets?status=closed&limit=10&cursor=next', $calls[0]['url']);
        self::assertArrayNotHasKey('Idempotency-Key', $calls[1]['headers']);
        self::assertSame('{"subject":"Subject","text":"Text"}', $calls[1]['body']);
        self::assertSame('idem-1', $calls[2]['headers']['Idempotency-Key']);
        self::assertSame('{"subject":"Subject","text":"Text","links":[{"kind":"app","id":"a-1","url":"https:\/\/a.example"}]}', $calls[2]['body']);
    }

    public function testTelemetryRequestsUseTheServerFieldNamesAndOmitUnsetFilters(): void
    {
        $reads = self::client($calls, ['searchTelemetryTraces', 'getTelemetryLogContext', 'upsertTelemetrySavedQuery', 'getTelemetryRuntimeHealth', 'getTelemetryDependencies'])->analyticsReads();
        $reads->searchTelemetryTraces(new TraceFilter(serviceName: 'api', minDurationMs: 50, errorsOnly: true));
        $reads->telemetryLogContext(new LogContextRequest(traceId: 't-1', windowNanoseconds: 60_000_000_000));
        $reads->upsertTelemetrySavedQuery(new SavedQueryRequest('Slow', SavedQuerySignal::TRACES, []));
        $reads->telemetryRuntimeHealth(new RuntimeHealthLookup([new Route('/users', 'GET'), new Route('/new')], 'api', 48));
        $reads->telemetryDependencies('2026-01-01T00:00:00Z');

        self::assertSame('{"serviceName":"api","minDurationMs":50,"errorsOnly":true}', $calls[0]['body']);
        self::assertSame('{"traceId":"t-1","window":60000000000}', $calls[1]['body']);
        self::assertSame('{"queryName":"Slow","signalKind":"traces","filter":{}}', $calls[2]['body']);
        self::assertStringEndsWith('/api/v1/telemetry/health/lookup', $calls[3]['url']);
        self::assertSame(
            '{"routes":[{"route":"/users","method":"GET"},{"route":"/new"}],"serviceName":"api","windowHours":48}',
            str_replace('\/', '/', $calls[3]['body']),
        );
        self::assertStringEndsWith('/api/v1/telemetry/dependencies?from=2026-01-01T00%3A00%3A00Z', $calls[4]['url']);
    }

    public function testAnIncidentListsRouteHealthAndTheCodeOfASpan(): void
    {
        $example = json_decode((string) file_get_contents(self::API . 'getTelemetryIncidentContext.json'), false, 512, JSON_THROW_ON_ERROR);
        $incident = IncidentContext::fromPayload($example->maximal);

        self::assertSame([1], array_map(static fn (RuntimeHealth $route): int => $route->serverErrors, $incident->health));
        self::assertSame('example', $incident->trace?->spans[0]->codePath);
        self::assertSame('example', $incident->trace->spans[0]->codeFunction);
        self::assertSame(1, $incident->trace->spans[0]->codeLine);
        self::assertSame([], IncidentContext::fromPayload($example->minimal)->health);
    }

    public function testARateThatIsNotKnownIsNull(): void
    {
        $health = RuntimeHealth::fromPayload((object) [
            'serviceName' => 'api', 'route' => '/new', 'telemetryCoverage' => TelemetryCoverage::UNINSTRUMENTED, 'serverErrors' => 0, 'slowRequests' => 0,
        ]);

        self::assertNull($health->errorRate);
        self::assertNull($health->p95Ms);
    }

    public function testErrorIssuesCanBeListedByTheirCode(): void
    {
        self::client($calls, ['listErrorIssues'])->adminErrorIssues()->list(codePath: 'src/Cases.php', codeFunction: 'Cases.close');

        self::assertStringEndsWith('/api/v1/error-issues?codePath=src%2FCases.php&codeFunction=Cases.close', $calls[0]['url']);
    }

    public function testStoredMetricsAndSystemsSendOnlyWhatIsGiven(): void
    {
        $reads = self::client($calls, ['queryTelemetryMetric', 'listTelemetrySystems', 'getTelemetrySystemUsage'])->analyticsReads();
        $reads->queryTelemetryMetric(new MetricQuery('system.cpu.time', filters: [new MetricLabelMatch('host.name', 'web-1')], groupBy: ['state']));
        $reads->listTelemetrySystems(new SystemListQuery(kind: SystemKind::HOST));
        $reads->telemetrySystemUsage('system-1', Range::WEEK);

        self::assertSame('{"metric":"system.cpu.time","filters":[{"label":"host.name","value":"web-1"}],"groupBy":["state"]}', $calls[0]['body']);
        self::assertStringEndsWith('/api/v1/telemetry/systems?kind=host', $calls[1]['url']);
        self::assertStringEndsWith('/api/v1/telemetry/systems/system-1/usage?range=7d', $calls[2]['url']);
    }

    public function testAMissingPeakIsApartFromZero(): void
    {
        $peaks = Peaks::fromPayload((object) ['cpuCores' => 0]);

        self::assertSame(0.0, $peaks->cpuCores);
        self::assertNull($peaks->memoryBytes);
    }

    public function testEveryTelemetryFilterUsesItsDescribedName(): void
    {
        self::assertSame(
            ['serviceName', 'httpRoute', 'minDurationMs', 'errorsOnly', 'from', 'to', 'limit', 'cursor', 'siteUuid'],
            array_keys((new TraceFilter('api', '/users', 50, true, 'f', 't', 10, 'c', 's-1'))->serialise()),
        );
        self::assertSame(
            ['serviceName', 'severity', 'traceId', 'route', 'contains', 'from', 'to', 'limit', 'cursor'],
            array_keys((new LogFilter('api', 'error', 't-1', '/users', 'x', 'f', 't', 10, 'c'))->serialise()),
        );
        self::assertSame(
            ['serviceName', 'traceId', 'anchor', 'window', 'limit'],
            array_keys((new LogContextRequest('api', 't-1', 'a', 60, 10))->serialise()),
        );
        self::assertSame(
            ['traceId', 'issueUuid', 'siteUuid', 'service', 'route', 'from', 'to'],
            array_keys((new IncidentRequest('t-1', 'i-1', 's-1', 'api', '/users', 'f', 't'))->serialise()),
        );
    }

    public function testRolesCanBeListedForOneOrganisation(): void
    {
        self::client($calls, ['listAuthProjectRoles'])->adminAuthProjects()->listAuthProjectRoles('proj-1', 'env-1', 'org-1');

        self::assertStringEndsWith('/environments/env-1/roles?organisationId=org-1', $calls[0]['url']);
    }

    /**
     * @param list<array{url: string, body: string, headers: array<string, string>}>|null $calls
     * @param-out list<array{url: string, body: string, headers: array<string, string>}> $calls
     * @param list<string> $examples operation ids whose example answers each call
     */
    private static function client(?array &$calls, array $examples): CustdClient
    {
        $calls = [];
        $transport = static function (string $method, string $url, mixed $body, string $bearer, array $headers = []) use (&$calls, &$examples): array {
            $calls[] = ['url' => $url, 'body' => is_string($body) ? $body : json_encode($body, JSON_THROW_ON_ERROR), 'headers' => $headers];
            $example = json_decode((string) file_get_contents(self::API . array_shift($examples) . '.json'), false, 512, JSON_THROW_ON_ERROR);

            return ['status' => 200, 'body' => json_encode($example->minimal, JSON_THROW_ON_ERROR)];
        };

        return new CustdClient('http://localhost:8080', 'client-token', ['admin_http_client' => $transport]);
    }
}
