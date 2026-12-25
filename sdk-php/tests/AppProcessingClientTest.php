<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests;

use HaakCo\Custd\Admin\App\AppProcessingConfigUpdateRequest;
use HaakCo\Custd\Admin\App\AppProcessingCreateJobRequest;
use HaakCo\Custd\Admin\App\AppProcessingDocumentCategory;
use HaakCo\Custd\Admin\App\AppProcessingMergeCandidatesRequest;
use HaakCo\Custd\Admin\App\AppProcessingMode;
use HaakCo\Custd\Admin\App\ProcessingMergeStrategy;
use HaakCo\Custd\Admin\App\ThreeWayMerge;
use HaakCo\Custd\CustdClient;
use PHPUnit\Framework\TestCase;

final class AppProcessingClientTest extends TestCase
{
    private const BASE = 'http://localhost:8080';

    /** @var list<array{route: string, body: mixed}> */
    private array $calls = [];

    public function testSubmitsListsReadsChecksStatusAndMergesProcessingCandidates(): void
    {
        $orgId = '01950000-0000-7000-8000-000000000001';
        $created = $this->client(202, self::fixture('jobQueued'))
            ->adminApps()
            ->createProcessingJob('meridian', new AppProcessingCreateJobRequest(
                'file-1',
                $orgId,
                AppProcessingMode::AUTO,
                'v1',
                'v1',
                'vision-default',
            ));
        $list = $this->client(200, self::fixture('jobList'))
            ->adminApps()
            ->listProcessingJobs('meridian', $orgId);
        $fetched = $this->client(200, self::fixture('jobQueued'))
            ->adminApps()
            ->getProcessingJob('meridian', 'job-1', $orgId);
        $status = $this->client(200, self::fixture('status'))
            ->adminApps()
            ->getProcessingStatus('meridian');
        $merged = $this->client(201, self::fixture('jobMerged'))
            ->adminApps()
            ->mergeProcessingCandidates('meridian', new AppProcessingMergeCandidatesRequest(
                $orgId,
                ['r1', 'r2'],
                'r1',
                'r2',
            ));

        self::assertSame('job-1', $created->jobId);
        self::assertCount(1, $list->jobs);
        self::assertSame('native_text', $list->jobs[0]->tierUsed);
        self::assertSame(0.94, $list->jobs[0]->confidence);
        self::assertSame('job-1', $fetched->jobId);
        self::assertSame(2, $status->workerCount);
        self::assertSame('merged-1', $merged->jobId);
        self::assertSame('tesseract', $merged->engineUsed);
        self::assertSame('vision_not_opted_in', $merged->fallbackReason);
        self::assertSame('not_opted_in', $merged->classificationStatus);

        $config = $this->client(200, self::fixture('config'))
            ->adminApps()
            ->getAppProcessingConfig('meridian');
        $updatedConfig = $this->client(200, self::fixture('config'))
            ->adminApps()
            ->updateAppProcessingConfig('meridian', new AppProcessingConfigUpdateRequest(
                true,
                25000000,
                [new AppProcessingDocumentCategory('invoice', 'Invoice', 'Billing invoices and statements')],
                'openai',
                'gpt-4o-mini',
            ));
        $usage = $this->client(200, self::fixture('usage'))
            ->adminApps()
            ->getAppProcessingUsage('meridian', '2026-12', $orgId);

        self::assertTrue($config->visionOptedIn);
        self::assertSame('invoice', $updatedConfig->categories[0]->slug);
        self::assertSame(3, $usage->visionJobsCount);
        self::assertSame(1, $usage->fallbackJobsCount);

        $processing = self::BASE . '/api/v1/processing/environments/meridian';
        self::assertSame([
            "POST {$processing}/jobs",
            "GET {$processing}/jobs?organisationId={$orgId}",
            "GET {$processing}/jobs/job-1?organisationId={$orgId}",
            "GET {$processing}/status",
            "POST {$processing}/candidates/merge",
            "GET {$processing}/config",
            "PUT {$processing}/config",
            "GET {$processing}/usage?month=2026-12&organisationId={$orgId}",
        ], array_column($this->calls, 'route'));
    }

    public function testThreeWayMergeAllStrategies(): void
    {
        $base = "line1\r\nline2\rline3\nline4\nline5";
        $user = "line1\nline2-user\nline3\nline4-agreed\nline5-user";
        $new = "line1\nline2\nline3-new\nline4-agreed\nline5-new";

        $kept = ThreeWayMerge::merge($base, $user, $new, ProcessingMergeStrategy::KEEP_USER_EDITS);
        self::assertTrue($kept->hasConflicts);
        self::assertSame(1, $kept->conflictCount);
        self::assertSame("line1\nline2-user\nline3-new\nline4-agreed\nline5-user", $kept->mergedText);
        self::assertSame(5, $kept->stats->totalLines);

        $preferred = ThreeWayMerge::merge($base, $user, $new, ProcessingMergeStrategy::PREFER_NEW_RESULT);
        self::assertSame("line1\nline2-user\nline3-new\nline4-agreed\nline5-new", $preferred->mergedText);

        $manual = ThreeWayMerge::merge($base, $user, $new, ProcessingMergeStrategy::MANUAL);
        self::assertStringContainsString("<<<<<<< USER_EDIT\nline5-user\n=======\nline5-new\n>>>>>>> NEW_RESULT", $manual->mergedText);
        self::assertStringContainsString('Line 5: requires manual resolution', $manual->conflictDetails ?? '');
    }

    private function client(int $status, string $body): CustdClient
    {
        $transport = function (string $method, string $url, mixed $sent) use ($status, $body): array {
            $this->calls[] = ['route' => "{$method} {$url}", 'body' => $sent];

            return ['status' => $status, 'headers' => ['content-type' => 'application/json'], 'body' => $body];
        };

        return new CustdClient(self::BASE, 'app-server-token', ['admin_http_client' => $transport]);
    }

    private static function fixture(string $key): string
    {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__ . '/../../contract-fixtures/app-processing.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);
        self::assertArrayHasKey($key, $decoded);

        return json_encode($decoded[$key], JSON_THROW_ON_ERROR);
    }
}
