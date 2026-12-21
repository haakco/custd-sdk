<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\ErrorIssueClient;
use PHPUnit\Framework\TestCase;

final class ErrorIssueClientTest extends TestCase
{
    public function test_list_sends_app_environment_filter_and_decodes_optional_app_fields(): void
    {
        $seenUrl = '';
        $body = json_encode([
            'openCount' => 2,
            'issues' => [
                [
                    'uuid' => 'iss-1',
                    'siteUuid' => 'site-1',
                    'siteName' => 'App',
                    'fingerprint' => 'fp-1',
                    'title' => 'Boom',
                    'exceptionType' => 'RuntimeException',
                    'culprit' => 'Charge.php',
                    'platform' => 'php',
                    'state' => 'open',
                    'eventCount' => 5,
                    'environments' => ['production'],
                    'firstSeenAt' => '2026-12-21T00:00:00Z',
                    'lastSeenAt' => '2026-12-21T01:00:00Z',
                    'firstRelease' => '1.0.0',
                    'lastRelease' => '1.0.1',
                    'appEnvironmentId' => 'env-123',
                    'appName' => 'Meridian',
                    'environmentName' => 'production',
                    'affectedUsers' => 42,
                ],
                [
                    'uuid' => 'iss-2',
                    'siteUuid' => 'site-1',
                    'siteName' => 'App',
                    'fingerprint' => 'fp-2',
                    'title' => 'Old',
                    'exceptionType' => 'RuntimeException',
                    'culprit' => 'Old.php',
                    'platform' => 'php',
                    'state' => 'open',
                    'eventCount' => 1,
                    'environments' => ['staging'],
                    'firstSeenAt' => '2026-12-21T00:00:00Z',
                    'lastSeenAt' => '2026-12-21T01:00:00Z',
                    'firstRelease' => '1.0.0',
                    'lastRelease' => '1.0.0',
                    'appEnvironmentId' => null,
                    'appName' => null,
                    'environmentName' => null,
                    'affectedUsers' => null,
                ],
            ],
        ], JSON_THROW_ON_ERROR);
        $client = new ErrorIssueClient(
            'https://api.example.test',
            'token',
            function (string $method, string $url) use (&$seenUrl, $body): array {
                $seenUrl = "{$method} {$url}";

                return ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
            },
        );
        $response = $client->list(appEnvironmentId: 'env-123');
        self::assertSame('GET https://api.example.test/api/v1/error-issues?appEnvironmentId=env-123', $seenUrl);
        self::assertSame('env-123', $response->issues[0]->appEnvironmentId);
        self::assertSame('Meridian', $response->issues[0]->appName);
        self::assertSame('production', $response->issues[0]->environmentName);
        self::assertSame(42, $response->issues[0]->affectedUsers);
        self::assertNull($response->issues[1]->appEnvironmentId);
        self::assertNull($response->issues[1]->appName);
        self::assertNull($response->issues[1]->environmentName);
        self::assertSame(0, $response->issues[1]->affectedUsers);
    }
}
