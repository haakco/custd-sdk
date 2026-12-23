<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\ErrorIssue\ErrorIssue;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueDetail;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueExport;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueExportListResponse;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueExportRequest;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueListResponse;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueStateRequest;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueListState;
use HaakCo\Custd\Admin\ErrorIssue\ErrorIssueSort;
use HaakCo\Custd\Admin\ErrorIssue\ReleaseCommitRequest;
use HaakCo\Custd\Admin\ErrorIssue\ReleaseCommitSummary;
use HaakCo\Custd\Admin\ErrorIssue\ReleaseRetentionHorizon;
use HaakCo\Custd\Admin\ErrorIssue\SourceMapListResponse;
use HaakCo\Custd\Admin\ErrorIssue\SourceMapReleaseDeleteResponse;
use HaakCo\Custd\Admin\ErrorIssue\SourceMapSummary;
use HaakCo\Custd\Admin\ErrorIssue\SourceMapUploadRequest;
use HaakCo\Custd\Problem;

/**
 * ErrorIssueClient lists and reads the error issues captured for the tenant's sites and moves them between
 * states.
 */
final class ErrorIssueClient
{
    private readonly ApiHttp $http;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * List a tenant's error issues.
     *
     * @param ErrorIssueListState::*|null $state
     * @param ErrorIssueSort::*|null $sort
     */
    public function list(?string $siteUuid = null, ?string $state = null, ?string $sort = null, ?int $limit = null, ?string $cursor = null, ?string $companySlug = null, ?string $appEnvironmentId = null): ErrorIssueListResponse
    {
        return ErrorIssueListResponse::fromPayload($this->http->object('GET', '/api/v1/error-issues', ['siteUuid' => $siteUuid, 'state' => $state, 'sort' => $sort, 'limit' => $limit, 'cursor' => $cursor, 'companySlug' => $companySlug, 'appEnvironmentId' => $appEnvironmentId], null));
    }

    /**
     * Get one error issue with its latest error.
     */
    public function get(string $issueUuid, ?string $companySlug = null): ErrorIssueDetail
    {
        return ErrorIssueDetail::fromPayload($this->http->object('GET', '/api/v1/error-issues/' . rawurlencode($issueUuid), ['companySlug' => $companySlug], null));
    }

    /**
     * Resolve, ignore or reopen an error issue.
     */
    public function updateState(string $issueUuid, ErrorIssueStateRequest $request, ?string $companySlug = null): ErrorIssue
    {
        return ErrorIssue::fromPayload($this->http->object('POST', '/api/v1/error-issues/' . rawurlencode($issueUuid) . '/state', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * List uploaded private release source maps.
     */
    public function listSourceMaps(?string $siteUuid = null, ?string $releaseName = null, ?string $companySlug = null): SourceMapListResponse
    {
        return SourceMapListResponse::fromPayload($this->http->object('GET', '/api/v1/error-sourcemaps', ['companySlug' => $companySlug, 'siteUuid' => $siteUuid, 'releaseName' => $releaseName], null));
    }

    /**
     * Upload a private release source map.
     */
    public function uploadSourceMap(SourceMapUploadRequest $request, ?string $companySlug = null): SourceMapSummary
    {
        return SourceMapSummary::fromPayload($this->http->object('POST', '/api/v1/error-sourcemaps', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Delete one uploaded source map.
     */
    public function deleteSourceMap(string $sourceMapUuid, ?string $companySlug = null): void
    {
        $this->http->none('DELETE', '/api/v1/error-sourcemaps/' . rawurlencode($sourceMapUuid), ['companySlug' => $companySlug], null);
    }

    /**
     * Delete all source maps for a Site release.
     */
    public function deleteSourceMapsByRelease(string $siteUuid, string $releaseName, ?string $companySlug = null): SourceMapReleaseDeleteResponse
    {
        return SourceMapReleaseDeleteResponse::fromPayload($this->http->object('DELETE', '/api/v1/error-sourcemaps/releases', ['companySlug' => $companySlug, 'siteUuid' => $siteUuid, 'releaseName' => $releaseName], null));
    }

    /**
     * Read the active releases whose commit indexes must be retained.
     */
    public function getReleaseRetentionHorizon(?string $companySlug = null): ReleaseRetentionHorizon
    {
        return ReleaseRetentionHorizon::fromPayload($this->http->object('GET', '/api/v1/releases/retention-horizon', ['companySlug' => $companySlug], null));
    }

    /**
     * Record the repository commit associated with a release.
     */
    public function upsertReleaseCommit(ReleaseCommitRequest $request, ?string $companySlug = null): ReleaseCommitSummary
    {
        return ReleaseCommitSummary::fromPayload($this->http->object('POST', '/api/v1/releases/commits', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * List error issue exports for the tenant.
     */
    public function listExports(?string $companySlug = null): ErrorIssueExportListResponse
    {
        return ErrorIssueExportListResponse::fromPayload($this->http->object('GET', '/api/v1/error-issues/exports', ['companySlug' => $companySlug], null));
    }

    /**
     * Create an error issue export in JSON or CSV format.
     */
    public function createExport(ErrorIssueExportRequest $request, ?string $companySlug = null): ErrorIssueExport
    {
        return ErrorIssueExport::fromPayload($this->http->object('POST', '/api/v1/error-issues/exports', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * Read the status and metadata of one error issue export.
     */
    public function getExport(string $exportUuid, ?string $companySlug = null): ErrorIssueExport
    {
        return ErrorIssueExport::fromPayload($this->http->object('GET', '/api/v1/error-issues/exports/' . rawurlencode($exportUuid), ['companySlug' => $companySlug], null));
    }

    /**
     * Download the raw JSON or CSV payload of a completed error issue export.
     */
    public function downloadExport(string $exportUuid, ?string $companySlug = null): string
    {
        $path = ApiHttp::withQuery('/api/v1/error-issues/exports/' . rawurlencode($exportUuid) . '/download', ['companySlug' => $companySlug]);
        $resp = $this->http->exchange('GET', $path, null, []);
        if ($resp['status'] >= 200 && $resp['status'] < 300) {
            return $resp['body'];
        }
        $problem = Problem::parse($resp['body']);
        if ($problem !== null) {
            throw new AdminProblemException($resp['status'], $problem);
        }
        throw new \RuntimeException("custd: error issue export download failed (HTTP {$resp['status']})");
    }
}
