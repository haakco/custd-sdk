<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\Database;
use HaakCo\Custd\AppHosting\Declaration;
use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\AppHosting\OrgDatabaseRestoreRequest;
use HaakCo\Custd\AppHosting\OrgDatabaseRetireRequest;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Fields;
use PHPUnit\Framework\TestCase;

/** Exercises 1B-b per-organisation databases, fleet migrations, and managed storage volume declarations. */
final class AppHostingOrgDatabasesTest extends TestCase
{
    public function testDeclarationRoundTripsPerOrganisationAndStorage(): void
    {
        $raw = file_get_contents(__DIR__.'/../../contract-fixtures/app-hosting.json');
        self::assertIsString($raw);
        $fixture = Fields::jsonObject(json_decode($raw, false, 512, JSON_THROW_ON_ERROR), 'fixture');
        $declPayload = Fields::object($fixture, 'declaration');

        $declaration = Declaration::fromPayload($declPayload);
        self::assertNotNull($declaration->database);
        self::assertTrue($declaration->database->perOrganisation);
        self::assertSame(8, $declaration->database->storageGib);
        self::assertCount(1, $declaration->storage);
        self::assertSame('ocr_scratch', $declaration->storage[0]->key);
        self::assertSame('/data/scratch', $declaration->storage[0]->mountPath);
        self::assertSame(2048, $declaration->storage[0]->sizeMib);

        $encoded = $declaration->serialise();
        self::assertTrue($encoded['database']['perOrganisation']);
        self::assertSame(8, $encoded['database']['storageGib']);
        self::assertArrayNotHasKey('storageGib', (new Database('postgres'))->serialise());
        self::assertSame('ocr_scratch', $encoded['storage'][0]['key']);
    }

    public function testOrgDatabasesAndFleetMigrationClientCalls(): void
    {
        $raw = file_get_contents(__DIR__.'/../../contract-fixtures/app-hosting.json');
        self::assertIsString($raw);
        $fixture = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($fixture);

        /** @var list<array{method:string,path:string,token:string,body:array<string, mixed>|string|null}> $recorded */
        $recorded = [];
        $transport = static function (string $method, string $url, array|string|null $body, string $token, array $headers) use (&$recorded, $fixture): array {
            $path = (string) parse_url($url, PHP_URL_PATH);
            $recorded[] = ['method' => $method, 'path' => $path, 'token' => $token, 'body' => $body];
            $payload = match (true) {
                $method === 'GET' && str_ends_with($path, '/org-databases') => $fixture['orgDatabaseList'],
                str_contains($path, '/org-databases/migrations/') => $fixture['fleetMigration'],
                str_ends_with($path, '/org-databases/migrate') => $fixture['fleetMigration'],
                str_ends_with($path, '/restore') => $fixture['scopedRestore'],
                default => $fixture['orgDatabase'],
            };

            return [
                'status' => 200,
                'body' => json_encode($payload, JSON_THROW_ON_ERROR),
                'headers' => [],
            ];
        };

        $client = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))->appHosting();
        $env = new Environment('acme', 'env-1');
        $orgUuid = '019a5a00-0000-7000-8000-000000000101';
        $migUuid = '019a5a00-0000-7000-8000-000000000201';

        $list = $client->listOrgDatabases($env);
        self::assertCount(1, $list->orgDatabases);
        self::assertTrue($list->orgDatabases[0]->readyForTraffic);

        $ensured = $client->ensureOrgDatabase($env, $orgUuid);
        self::assertSame('hdb-101', $ensured->hostingDatabaseUuid);

        $single = $client->orgDatabase($env, $orgUuid);
        self::assertSame(0, $single->lastMigrationExitCode);

        $started = $client->startOrgDatabaseFleetMigration($env, '5');
        self::assertSame(1, $started->completedCount);

        $read = $client->orgDatabaseFleetMigration($env, $migUuid);
        self::assertCount(1, $read->targets);

        $retried = $client->retryOrgDatabaseFleetMigration($env, $migUuid);
        self::assertSame('completed', $retried->state);

        $restored = $client->restoreOrgDatabase($env, $orgUuid, new OrgDatabaseRestoreRequest(true, '2026-12-15T17:55:00Z'));
        self::assertSame('queued', $restored->status);
        self::assertSame($fixture['scopedRestore']['phase'], $restored->phase);
        self::assertSame($fixture['scopedRestore']['requestedAt'], $restored->requestedAt);
        self::assertNull($restored->failureReason);
        self::assertNull($restored->completedAt);

        $retired = $client->retireOrgDatabase($env, $orgUuid, new OrgDatabaseRetireRequest(true, 7));
        self::assertSame('ready', $retired->state);

        self::assertCount(8, $recorded);
        self::assertSame('token', $recorded[0]['token']);
        self::assertSame('/api/v1/app-hosting/companies/acme/environments/env-1/org-databases', $recorded[0]['path']);
        self::assertSame('/api/v1/app-hosting/companies/acme/environments/env-1/org-databases/'.$orgUuid.'/restore', $recorded[6]['path']);
        self::assertSame(['confirm' => true, 'recoveryTargetTime' => '2026-12-15T17:55:00Z'], $recorded[6]['body']);
        self::assertSame(['confirm' => true, 'retainDays' => 7], $recorded[7]['body']);
    }
}
