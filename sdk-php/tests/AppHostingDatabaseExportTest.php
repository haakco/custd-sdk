<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Database exports read sourceLabel, capturedAt, and restorable, and decode older responses without them. */
final class AppHostingDatabaseExportTest extends TestCase
{
    public function testDatabaseExportsReadOptionalFieldsAndLegacyPayloads(): void
    {
        $body = '{"exports":['
            .'{"id":"exp-1","status":"ready","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":true,'
            .'"sourceLabel":"scheduled-backup","capturedAt":"2026-12-15T10:30:00Z","restorable":true},'
            .'{"id":"exp-2","status":"ready","format":"pg_dump_custom","restoreTool":"pg_restore","downloadable":true}]}';
        $transport = static fn (): array => ['status' => 200, 'body' => $body, 'headers' => []];
        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);

        [$full, $legacy] = $client->appHosting()->databaseExports(new Environment('acme', 'env-1'))->exports;

        self::assertSame('scheduled-backup', $full->sourceLabel);
        self::assertSame('2026-12-15T10:30:00Z', $full->capturedAt);
        self::assertTrue($full->restorable);
        self::assertNull($legacy->sourceLabel);
        self::assertNull($legacy->capturedAt);
        self::assertFalse($legacy->restorable);
    }
}
