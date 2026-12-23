<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Analytics\Telemetry\LogContextRequest;
use HaakCo\Custd\Analytics\Telemetry\RuntimeHealthQuery;
use HaakCo\Custd\Analytics\Telemetry\SavedQueryRequest;
use HaakCo\Custd\Analytics\Telemetry\SavedQuerySignal;
use HaakCo\Custd\Analytics\Telemetry\TraceFilter;
use HaakCo\Custd\CustdClient;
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
        $reads->telemetryRuntimeHealth(new RuntimeHealthQuery('api', '/users', 48));
        $reads->telemetryDependencies('2026-01-01T00:00:00Z');

        self::assertSame('{"ServiceName":"api","MinDurationMS":50,"ErrorsOnly":true}', $calls[0]['body']);
        self::assertSame('{"TraceID":"t-1","Window":60000000000}', $calls[1]['body']);
        self::assertSame('{"queryName":"Slow","signalKind":"traces","filter":{}}', $calls[2]['body']);
        self::assertStringEndsWith('/api/v1/telemetry/health?service=api&route=%2Fusers&windowHours=48', $calls[3]['url']);
        self::assertStringEndsWith('/api/v1/telemetry/dependencies?from=2026-01-01T00%3A00%3A00Z', $calls[4]['url']);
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
