<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueExportFormat;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueExportRequest;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueExportStatus;
use HaakCo\Custd\Admin\ErrorIssue\ReleaseCommitRequest;
use HaakCo\Custd\Admin\ErrorIssue\SourceMapUploadRequest;
use HaakCo\Custd\Admin\ErrorIssueClient;
use HaakCo\Custd\Admin\Site\ErrorMessageCaptureRequest;
use HaakCo\Custd\Admin\Site\ServerErrorSiteEnabledRequest;
use HaakCo\Custd\Admin\Site\SiteAppEnvironmentLinkRequest;
use HaakCo\Custd\Admin\SiteClient;
use HaakCo\Custd\Admin\SiteDomain\SiteAlertDestinationRequest;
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

    public function test_site_and_environment_error_tracking_routes(): void
    {
        $sitePayload = [
            'allowedEnvironments' => ['production'],
            'allowedOrigins' => ['https://app.example.test'],
            'captureErrorMessages' => true,
            'companySlug' => 'acme',
            'enabled' => true,
            'environment' => 'production',
            'identityMode' => 'cookieless',
            'linkedAppEnvironmentId' => 'env-1',
            'linkedAppName' => 'Meridian',
            'linkedEnvironmentName' => 'production',
            'managedByCustd' => true,
            'name' => 'Meridian server errors',
            'rateLimitPerMinute' => 120,
            'retentionDays' => 90,
            'sendDefaultPii' => false,
            'siteUuid' => 'site-1',
        ];
        $recipientsPayload = [
            'environmentId' => 'env-1',
            'recipients' => [
                ['userUuid' => 'user-1', 'name' => 'Alice', 'email' => 'alice@example.test'],
            ],
        ];
        $queue = [
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($sitePayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['suggestions' => [['siteUuid' => 'site-1', 'siteName' => 'Web', 'environment' => 'prod', 'candidates' => [['environmentId' => 'env-1', 'appSlug' => 'meridian', 'appName' => 'Meridian', 'environmentSlug' => 'prod', 'environmentName' => 'Production', 'reason' => 'origin', 'score' => 90]]]]])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($sitePayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['created' => true, 'site' => $sitePayload, 'writeKey' => 'site_pk_secret', 'synced' => true])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['writeKey' => 'site_pk_rotated', 'synced' => false])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($sitePayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($recipientsPayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($recipientsPayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['updatedCount' => 3])],
        ];
        /** @var list<array{method: string, url: string, body: mixed}> $calls */
        $calls = [];
        $client = new SiteClient(
            'https://api.example.test',
            'token',
            static function (string $method, string $url, mixed $body) use (&$queue, &$calls): array {
                $calls[] = ['method' => $method, 'url' => $url, 'body' => $body];

                return array_shift($queue);
            },
        );

        $linked = $client->setAppEnvironment('site-1', new SiteAppEnvironmentLinkRequest('env-1'), 'acme');
        self::assertTrue($linked->captureErrorMessages);
        self::assertFalse($linked->sendDefaultPii);
        self::assertTrue($linked->managedByCustd);
        self::assertSame('env-1', $linked->linkedAppEnvironmentId);
        self::assertSame('Meridian', $linked->linkedAppName);
        self::assertSame('production', $linked->linkedEnvironmentName);

        $suggestions = $client->listAppLinkSuggestions('acme');
        self::assertCount(1, $suggestions->suggestions);
        self::assertSame(90, $suggestions->suggestions[0]->candidates[0]->score);

        self::assertTrue($client->setErrorMessageCapture('site-1', new ErrorMessageCaptureRequest(true), 'acme')->captureErrorMessages);

        $ensured = $client->ensureEnvironmentServerErrorSite('env-1', 'acme');
        self::assertTrue($ensured->created);
        self::assertSame('site_pk_secret', $ensured->writeKey);
        self::assertSame('site-1', $ensured->site->siteUuid);

        self::assertTrue($ensured->synced);
        $rotated = $client->rotateEnvironmentServerErrorSiteKey('env-1', 'acme');
        self::assertSame('site_pk_rotated', $rotated->writeKey);
        self::assertFalse($rotated->synced);
        self::assertTrue($client->setEnvironmentServerErrorSiteEnabled('env-1', new ServerErrorSiteEnabledRequest(false), 'acme')->enabled);

        $gotRecipients = $client->getEnvironmentAlertRecipients('env-1', 'acme');
        self::assertSame('env-1', $gotRecipients->environmentId);
        self::assertSame('alice@example.test', $gotRecipients->recipients[0]->email);

        $setRecipients = $client->setEnvironmentAlertRecipients('env-1', new SiteAlertDestinationRequest(['user-1']), 'acme');
        self::assertSame('user-1', $setRecipients->recipients[0]->userUuid);

        self::assertSame(3, $client->setEnvironmentErrorMessageCapture('env-1', new ErrorMessageCaptureRequest(false), 'acme')->updatedCount);

        self::assertSame('PUT', $calls[0]['method']);
        self::assertSame('https://api.example.test/api/v1/sites/site-1/app-environment?companySlug=acme', $calls[0]['url']);
        self::assertSame(['environmentId' => 'env-1'], $calls[0]['body']);
        self::assertSame('GET', $calls[1]['method']);
        self::assertSame('https://api.example.test/api/v1/sites/app-link-suggestions?companySlug=acme', $calls[1]['url']);
        self::assertSame('PUT', $calls[2]['method']);
        self::assertSame('https://api.example.test/api/v1/sites/site-1/error-message-capture?companySlug=acme', $calls[2]['url']);
        self::assertSame(['enabled' => true], $calls[2]['body']);
        self::assertSame('POST', $calls[3]['method']);
        self::assertSame('https://api.example.test/api/v1/admin/environments/env-1/server-error-site?companySlug=acme', $calls[3]['url']);
        self::assertSame('POST', $calls[4]['method']);
        self::assertSame('https://api.example.test/api/v1/admin/environments/env-1/server-error-site/rotate-key?companySlug=acme', $calls[4]['url']);
        self::assertSame('PUT', $calls[5]['method']);
        self::assertSame('https://api.example.test/api/v1/admin/environments/env-1/server-error-site/enabled?companySlug=acme', $calls[5]['url']);
        self::assertSame(['enabled' => false], $calls[5]['body']);
        self::assertSame('GET', $calls[6]['method']);
        self::assertSame('https://api.example.test/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme', $calls[6]['url']);
        self::assertSame('PUT', $calls[7]['method']);
        self::assertSame('https://api.example.test/api/v1/admin/environments/env-1/alert-recipients?companySlug=acme', $calls[7]['url']);
        self::assertSame(['memberUuids' => ['user-1']], $calls[7]['body']);
        self::assertSame('PUT', $calls[8]['method']);
        self::assertSame('https://api.example.test/api/v1/admin/environments/env-1/error-message-capture?companySlug=acme', $calls[8]['url']);
        self::assertSame(['enabled' => false], $calls[8]['body']);
    }

    public function test_sourcemaps_release_commits_and_error_issue_export_routes(): void
    {
        $sourceMap = [
            'artifactPath' => 'dist/app.js.map',
            'byteSize' => 128,
            'contentSha256' => str_repeat('a', 64),
            'createdAt' => '2026-12-21T00:00:00Z',
            'releaseName' => '1.2.3',
            'siteUuid' => 'site-1',
            'uuid' => 'sm-1',
        ];
        $exportPayload = [
            'appEnvironmentId' => 'env-1',
            'completedAt' => '2026-12-21T00:01:00Z',
            'createdAt' => '2026-12-21T00:00:00Z',
            'expiresAt' => '2026-12-28T00:00:00Z',
            'format' => ErrorIssueExportFormat::CSV,
            'issueCount' => 12,
            'status' => ErrorIssueExportStatus::COMPLETED,
            'uuid' => 'exp-1',
        ];
        $queue = [
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['sourceMaps' => [$sourceMap], 'truncated' => true])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($sourceMap)],
            ['status' => 204, 'headers' => [], 'body' => ''],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['deletedCount' => 2])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['activeUntil' => '2026-12-31T00:00:00Z', 'commitSha' => 'abcdef123456', 'releaseName' => '1.2.3', 'repository' => 'haakco/app', 'updatedAt' => '2026-12-21T00:00:00Z'])],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode(['exports' => [$exportPayload]])],
            ['status' => 201, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($exportPayload)],
            ['status' => 200, 'headers' => ['content-type' => 'application/json'], 'body' => self::encode($exportPayload)],
            ['status' => 200, 'headers' => ['content-type' => 'text/csv; charset=utf-8'], 'body' => "uuid,title\niss-1,Boom\n"],
            ['status' => 404, 'headers' => ['content-type' => 'application/problem+json'], 'body' => self::encode(['type' => 'about:blank', 'title' => 'Not found', 'status' => 404, 'code' => 'not_found', 'detail' => 'missing export', 'retryability' => 'none', 'nextAction' => ['action' => 'none']])],
        ];
        /** @var list<array{method: string, url: string, body: mixed}> $calls */
        $calls = [];
        $client = new ErrorIssueClient(
            'https://api.example.test',
            'token',
            static function (string $method, string $url, mixed $body) use (&$queue, &$calls): array {
                $calls[] = ['method' => $method, 'url' => $url, 'body' => $body];

                return array_shift($queue);
            },
        );

        $listedMaps = $client->listSourceMaps('site-1', '1.2.3', 'acme');
        self::assertCount(1, $listedMaps->sourceMaps);
        self::assertSame('sm-1', $listedMaps->sourceMaps[0]->uuid);
        self::assertTrue($listedMaps->truncated);

        $uploaded = $client->uploadSourceMap(new SourceMapUploadRequest('dist/app.js.map', '{"version":3}', '1.2.3', 'site-1'), 'acme');
        self::assertSame(128, $uploaded->byteSize);

        $client->deleteSourceMap('sm-1', 'acme');
        self::assertSame(2, $client->deleteSourceMapsByRelease('site-1', '1.2.3', 'acme')->deletedCount);

        $commit = $client->upsertReleaseCommit(new ReleaseCommitRequest('abcdef123456', '1.2.3', 'haakco/app', '2026-12-31T00:00:00Z'), 'acme');
        self::assertSame('abcdef123456', $commit->commitSha);

        self::assertCount(1, $client->listExports('acme')->exports);
        self::assertSame('exp-1', $client->createExport(new ErrorIssueExportRequest(ErrorIssueExportFormat::CSV, 'env-1'), 'acme')->uuid);
        self::assertSame(ErrorIssueExportStatus::COMPLETED, $client->getExport('exp-1', 'acme')->status);
        self::assertSame("uuid,title\niss-1,Boom\n", $client->downloadExport('exp-1', 'acme'));

        try {
            $client->downloadExport('missing', 'acme');
            self::fail('expected AdminProblemException');
        } catch (\HaakCo\Custd\Admin\AdminProblemException $e) {
            self::assertSame(404, $e->status);
            self::assertSame('not_found', $e->problem->code);
        }

        self::assertSame('GET', $calls[0]['method']);
        self::assertSame('https://api.example.test/api/v1/error-sourcemaps?siteUuid=site-1&releaseName=1.2.3&companySlug=acme', $calls[0]['url']);
        self::assertSame('POST', $calls[1]['method']);
        self::assertSame('https://api.example.test/api/v1/error-sourcemaps?companySlug=acme', $calls[1]['url']);
        self::assertSame(['artifactPath' => 'dist/app.js.map', 'content' => '{"version":3}', 'releaseName' => '1.2.3', 'siteUuid' => 'site-1'], $calls[1]['body']);
        self::assertSame('DELETE', $calls[2]['method']);
        self::assertSame('https://api.example.test/api/v1/error-sourcemaps/sm-1?companySlug=acme', $calls[2]['url']);
        self::assertSame('DELETE', $calls[3]['method']);
        self::assertSame('https://api.example.test/api/v1/error-sourcemaps/releases?siteUuid=site-1&releaseName=1.2.3&companySlug=acme', $calls[3]['url']);
        self::assertSame('POST', $calls[4]['method']);
        self::assertSame('https://api.example.test/api/v1/releases/commits?companySlug=acme', $calls[4]['url']);
        self::assertSame('GET', $calls[5]['method']);
        self::assertSame('https://api.example.test/api/v1/error-issues/exports?companySlug=acme', $calls[5]['url']);
        self::assertSame('POST', $calls[6]['method']);
        self::assertSame('https://api.example.test/api/v1/error-issues/exports?companySlug=acme', $calls[6]['url']);
        self::assertSame(['format' => 'csv', 'appEnvironmentId' => 'env-1'], $calls[6]['body']);
        self::assertSame('GET', $calls[7]['method']);
        self::assertSame('https://api.example.test/api/v1/error-issues/exports/exp-1?companySlug=acme', $calls[7]['url']);
        self::assertSame('GET', $calls[8]['method']);
        self::assertSame('https://api.example.test/api/v1/error-issues/exports/exp-1/download?companySlug=acme', $calls[8]['url']);
    }

    private static function encode(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR);
    }
}
