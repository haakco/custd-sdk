<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\AppProcessingConfig;
use HaakCo\Custd\Admin\App\AppProcessingConfigUpdateRequest;
use HaakCo\Custd\Admin\App\AppProcessingCreateJobRequest;
use HaakCo\Custd\Admin\App\AppProcessingJob;
use HaakCo\Custd\Admin\App\AppProcessingJobList;
use HaakCo\Custd\Admin\App\AppProcessingMergeCandidatesRequest;
use HaakCo\Custd\Admin\App\AppProcessingStatus;
use HaakCo\Custd\Admin\App\AppProcessingUsage;
use HaakCo\Custd\Admin\App\ProcessingMergeResult;
use HaakCo\Custd\Admin\App\ProcessingMergeStrategy;
use HaakCo\Custd\Admin\App\ThreeWayMerge;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

/**
 * Asset processing jobs, configuration, usage, and deterministic three-way merge.
 */
final readonly class AppProcessingClient
{
    public function __construct(private AdminAppClient $apps)
    {
    }

    public function mergeCandidates(string $slug, AppProcessingMergeCandidatesRequest $request): AppProcessingJob
    {
        return $this->apps->mergeProcessingCandidates($slug, $request);
    }

    public function getConfig(string $slug): AppProcessingConfig
    {
        return $this->apps->getAppProcessingConfig($slug);
    }

    public function updateConfig(string $slug, AppProcessingConfigUpdateRequest $request): AppProcessingConfig
    {
        return $this->apps->updateAppProcessingConfig($slug, $request);
    }

    public function createJob(string $slug, AppProcessingCreateJobRequest $request): AppProcessingJob
    {
        return $this->apps->createProcessingJob($slug, $request);
    }

    public function listJobs(
        string $slug,
        ?string $organisationId = null,
        ?int $limit = null,
        ?int $offset = null,
    ): AppProcessingJobList {
        return $this->apps->listProcessingJobs($slug, $organisationId, $limit, $offset);
    }

    public function getJob(string $slug, string $jobId, ?string $organisationId = null): AppProcessingJob
    {
        return $this->apps->getProcessingJob($slug, $jobId, $organisationId);
    }

    public function getStatus(string $slug): AppProcessingStatus
    {
        return $this->apps->getProcessingStatus($slug);
    }

    public function getUsage(
        string $slug,
        ?string $month = null,
        ?string $organisationId = null,
    ): AppProcessingUsage {
        return $this->apps->getAppProcessingUsage($slug, $month, $organisationId);
    }

    public function threeWayMerge(
        string $base,
        string $userEdited,
        string $newResult,
        string $strategy = ProcessingMergeStrategy::KEEP_USER_EDITS,
    ): ProcessingMergeResult {
        return ThreeWayMerge::merge($base, $userEdited, $newResult, $strategy);
    }
}
