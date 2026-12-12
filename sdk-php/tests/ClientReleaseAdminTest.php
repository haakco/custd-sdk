<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\AppNativeSignInRequest;
use HaakCo\Custd\Admin\AuthProject\ClientReleaseFile;
use HaakCo\Custd\Admin\AuthProject\CreateClientReleaseRequest;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

/** Client-release admin operations and the native sign-in declaration hit their routes with their bodies. */
final class ClientReleaseAdminTest extends TestCase
{
    public function testClientReleaseLifecycleHitsTheEnvironmentPaths(): void
    {
        $calls = [];
        $release = '{"releaseId":"r","version":"1.2.0","state":"verified","fileCount":1,"totalBytes":5,"createdAt":"2026-12-12T00:00:00Z",'
            . '"manifest":{"schema":1,"releaseId":"r","releaseVersion":"1.2.0","createdAt":"2026-12-12T00:00:00Z",'
            . '"files":[{"os":"darwin","arch":"arm64","name":"app.bin","sha256":"abc","size":5}]}}';
        $responses = [
            '{"releases":[]}',
            $release,
            '{"os":"darwin","arch":"arm64","name":"app.bin","sha256":"abc","size":5}',
            $release,
            $release,
        ];
        $client = new CustdClient('http://localhost:8080', 'token', [
            'admin_http_client' => static function (string $method, string $url, mixed $body, string $token, array $headers) use (&$calls, &$responses): array {
                $calls[] = ['method' => $method, 'url' => $url, 'body' => $body, 'headers' => $headers];

                return ['status' => 200, 'body' => array_shift($responses)];
            },
        ]);
        $releases = $client->adminAuthProjects()->clientReleases();
        $base = 'http://localhost:8080/api/v1/admin/auth-projects/p/environments/e/client-releases';

        $releases->list('p', 'e', 3);
        $created = $releases->create('p', 'e', new CreateClientReleaseRequest('1.2.0', [
            new ClientReleaseFile('darwin', 'arm64', 'app.bin', 'abc', 5),
        ]));
        $releases->uploadFile('p', 'e', 'r', 'darwin', 'arm64', 'app.bin', 'bytes');
        $releases->verify('p', 'e', 'r');
        $releases->withdraw('p', 'e', 'r');

        self::assertSame('1.2.0', $created->manifest->releaseVersion);
        self::assertSame([
            ['GET', $base . '?limit=3'],
            ['POST', $base],
            ['POST', $base . '/r/files/darwin/arm64/app.bin'],
            ['POST', $base . '/r/verify'],
            ['POST', $base . '/r/withdraw'],
        ], array_map(static fn (array $call): array => [$call['method'], $call['url']], $calls));
        self::assertSame('bytes', $calls[2]['body']);
        self::assertSame('application/octet-stream', $calls[2]['headers']['Content-Type']);
    }

    public function testSetNativeSignInPostsTheDeclarationWithItsIdempotencyKey(): void
    {
        $calls = [];
        $summary = '{"appId":"a1","slug":"acme","name":"Acme","environmentId":"e1","host":"acme.example",'
            . '"url":"https://acme.example","status":"live","signIn":true}';
        $client = new CustdClient('http://localhost:8080', 'token', [
            'admin_http_client' => static function (string $method, string $url, mixed $body, string $token, array $headers) use (&$calls, $summary): array {
                $calls[] = ['method' => $method, 'url' => $url, 'body' => $body, 'headers' => $headers];

                return ['status' => 200, 'body' => $summary];
            },
        ]);

        $client->adminApps()->setNativeSignIn('acme', new AppNativeSignInRequest(true, 3, 'donewhen'), 'idem-1');

        self::assertSame('POST', $calls[0]['method']);
        self::assertSame('http://localhost:8080/api/v1/admin/apps/acme/native-sign-in', $calls[0]['url']);
        self::assertSame(
            ['enabled' => true, 'expectedRevision' => 3, 'customScheme' => 'donewhen'],
            $calls[0]['body'],
        );
        self::assertSame('idem-1', $calls[0]['headers']['Idempotency-Key']);
    }
}
