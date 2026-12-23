<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Database exports read sourceLabel, capturedAt, and restorable, and decode older responses without them. */
final class AppHostingDatabaseExportTest extends TestCase
{
    public function testAnExportNamesItsBackupSourceOrSendsNoBody(): void
    {
        $bodies = [];
        $transport = static function (string $method, string $url, mixed $body) use (&$bodies): array {
            $bodies[] = $body;

            return ['status' => 201, 'body' => '{"id":"exp-1","status":"preparing","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":false,"restorable":false}', 'headers' => []];
        };
        $hosting = (new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]))->appHosting();
        $env = new Environment('acme', 'env-1');

        $hosting->requestDatabaseExport($env);
        $hosting->requestDatabaseExport($env, 'source-1');

        self::assertSame([null, ['sourceId' => 'source-1']], $bodies);

        // A blank id must not fall through to an export of the live database.
        $this->expectException(\InvalidArgumentException::class);
        $hosting->requestDatabaseExport($env, ' ');
    }

    public function testDatabaseExportsReadOptionalFields(): void
    {
        $body = '{"exports":['
            .'{"id":"exp-1","status":"ready","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":true,'
            .'"sourceLabel":"scheduled-backup","capturedAt":"2026-12-15T10:30:00Z","restorable":true},'
            .'{"id":"exp-2","status":"ready","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":true,"restorable":false}]}';
        $transport = static fn (): array => ['status' => 200, 'body' => $body, 'headers' => []];
        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);

        [$full, $live] = $client->appHosting()->databaseExports(new Environment('acme', 'env-1'))->exports;

        self::assertSame('scheduled-backup', $full->sourceLabel);
        self::assertSame('2026-12-15T10:30:00Z', $full->capturedAt);
        self::assertTrue($full->restorable);
        self::assertNull($live->sourceLabel);
        self::assertNull($live->capturedAt);
        self::assertFalse($live->restorable);
    }
}
