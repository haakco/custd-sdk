<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\AppHosting\Bucket;
use HaakCo\Custd\AppHosting\BucketObjectRestoreRequest;
use HaakCo\Custd\AppHosting\BucketVersionQuery;
use HaakCo\Custd\AppHosting\Declaration;
use HaakCo\Custd\AppHosting\Environment;
use HaakCo\Custd\AppHosting\Server;
use HaakCo\Custd\AppHosting\ServerResources;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class AppHostingBucketVersioningTest extends TestCase
{
    public function testBucketVersionsRestoreAndDeclaration(): void
    {
        $sent = [];
        $transport = static function (string $method, string $url, array|string|null $body, string $token, array $headers) use (&$sent): array {
            $sent[] = [$method, $url, $body];
            if (str_contains($url, '/bucket/versions')) {
                return [
                    'status' => 200,
                    'body' => '{"versions":[{"key":"uploads/a.pdf","versionId":"v1","isLatest":true,"isDeleteMarker":false,"size":42,"lastModified":"2026-12-17T06:00:00Z","etag":"\\"abc\\""}],"nextKeyMarker":"uploads/a.pdf","nextVersionIdMarker":"v1","truncated":true}',
                    'headers' => [],
                ];
            }
            if (str_contains($url, '/bucket/restore')) {
                return [
                    'status' => 200,
                    'body' => '{"key":"uploads/a.pdf","sourceVersionId":"v1","restoredVersionId":"v2","etag":"\\"abc\\"","restoredAt":"2026-12-17T06:05:00Z"}',
                    'headers' => [],
                ];
            }

            return [
                'status' => 200,
                'body' => '{"databases":[],"buckets":[{"name":"b1","status":"ready","capacityBytes":1073741824,"usageStale":false,"versioning":{"mode":"enabled","noncurrentRetentionDays":30,"state":"applied","appliedMode":"enabled","appliedRetentionDays":30,"appliedAt":"2026-12-17T06:00:00Z"}}]}',
                'headers' => [],
            ];
        };

        $client = new CustdClient('http://localhost:8080', 'token', ['admin_http_client' => $transport]);
        $env = new Environment('acme', 'env-1');

        $page = $client->appHosting()->listBucketVersions(
            $env,
            new BucketVersionQuery('uploads/', 'uploads/a', 'v0', 25),
        );
        self::assertTrue($page->truncated);
        self::assertSame('v1', $page->versions[0]->versionId);

        $restored = $client->appHosting()->restoreBucketObject(
            $env,
            new BucketObjectRestoreRequest('uploads/a.pdf', 'v1', true),
        );
        self::assertSame('v2', $restored->restoredVersionId);

        $resources = $client->appHosting()->resources($env);
        self::assertSame('applied', $resources->buckets[0]->versioning?->state);

        $declaration = new Declaration(
            new Server('sel-1', 'node', '/health', 8080, new ServerResources(100, 128), ['node', 'server.js']),
            bucket: new Bucket(10, 'enabled', 30),
        );
        self::assertSame(
            ['packageGib' => 10, 'versioning' => 'enabled', 'noncurrentRetentionDays' => 30],
            $declaration->serialise()['bucket'],
        );

        self::assertSame(
            'http://localhost:8080/api/v1/app-hosting/companies/acme/environments/env-1/bucket/versions?prefix=uploads%2F&keyMarker=uploads%2Fa&versionIdMarker=v0&limit=25',
            $sent[0][1],
        );
        self::assertSame(['key' => 'uploads/a.pdf', 'versionId' => 'v1', 'confirm' => true], $sent[1][2]);
    }

    public function testBucketValidationRejectsEmptyOrNegativeInputs(): void
    {
        $client = new CustdClient('http://localhost:8080', 'token', [
            'admin_http_client' => static fn (): array => ['status' => 200, 'body' => '{"versions":[],"truncated":false}', 'headers' => []],
        ]);
        $env = new Environment('acme', 'env-1');

        try {
            $client->appHosting()->listBucketVersions($env, new BucketVersionQuery(limit: -1));
            self::fail('expected InvalidArgumentException');
        } catch (\InvalidArgumentException $e) {
            self::assertStringContainsString('limit', $e->getMessage());
        }

        try {
            $client->appHosting()->restoreBucketObject($env, new BucketObjectRestoreRequest(' ', 'v1', true));
            self::fail('expected InvalidArgumentException');
        } catch (\InvalidArgumentException $e) {
            self::assertStringContainsString('key', $e->getMessage());
        }

        $this->expectException(\InvalidArgumentException::class);
        $client->appHosting()->restoreBucketObject($env, new BucketObjectRestoreRequest('uploads/a.pdf', ' ', true));
    }
}
