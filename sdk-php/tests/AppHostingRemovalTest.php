<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\Environment;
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
}
