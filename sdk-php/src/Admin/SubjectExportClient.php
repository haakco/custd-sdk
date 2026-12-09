<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SubjectExport\SubjectExportCreateRequest;
use HaakCo\Custd\Admin\SubjectExport\SubjectExportListResponse;
use HaakCo\Custd\Admin\SubjectExport\SubjectExportResponse;
use HaakCo\Custd\Admin\SubjectExport\SubjectExportScope;

/**
 * SubjectExportClient queues, reads, cancels and downloads a tenant's subject exports. A downloaded bundle is the
 * subject's personal data: never log it or echo it into an error message. A system administrator names the tenant
 * with companySlug.
 */
final class SubjectExportClient
{
    private readonly ApiHttp $http;

    /** @var string|callable():string */
    private readonly mixed $token;

    /** @var callable|null */
    private $transport;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(private readonly string $baseUrl, string|callable $token, ?callable $transport = null)
    {
        $this->token = $token;
        $this->transport = $transport;
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * Queue a subject export.
     */
    public function create(SubjectExportCreateRequest $request, ?string $companySlug = null): SubjectExportResponse
    {
        return SubjectExportResponse::fromPayload($this->http->object('POST', '/api/v1/admin/subject-exports', ['companySlug' => $companySlug], $request->serialise()));
    }

    /**
     * List the tenant's subject exports, newest first. A null limit uses the server default; the server accepts 1
     * to 1000.
     */
    public function list(?int $limit = null, ?string $companySlug = null): SubjectExportListResponse
    {
        return SubjectExportListResponse::fromPayload($this->http->object('GET', '/api/v1/admin/subject-exports', ['limit' => $limit, 'companySlug' => $companySlug], null));
    }

    /**
     * Get subject export status.
     */
    public function get(string $requestId, ?string $companySlug = null): SubjectExportResponse
    {
        return SubjectExportResponse::fromPayload($this->http->object('GET', '/api/v1/admin/subject-exports/' . rawurlencode($requestId), ['companySlug' => $companySlug], null));
    }

    /**
     * Cancel a subject export.
     */
    public function cancel(string $requestId, ?string $companySlug = null): SubjectExportResponse
    {
        return SubjectExportResponse::fromPayload($this->http->object('POST', '/api/v1/admin/subject-exports/' . rawurlencode($requestId) . '/cancel', ['companySlug' => $companySlug], null));
    }

    /**
     * Stream one artifact of a completed subject export into `$sink` as it arrives, then verify its length and
     * SHA-256 checksum against the server's Content-Length and X-Checksum-SHA256. A mismatch throws after the bytes
     * were written, so discard the sink's contents on any exception. An expired export answers 410 Gone: request a
     * new export.
     *
     * @param SubjectExportScope::ACCESS|SubjectExportScope::PORTABILITY $scope
     * @param resource $sink A writable stream, such as an opened file.
     */
    public function download(string $requestId, string $scope, mixed $sink, ?string $companySlug = null): StreamedDownload
    {
        return Http::verifiedDownload(
            $this->baseUrl,
            $this->token,
            $this->transport,
            ApiHttp::withQuery('/subject-exports/' . rawurlencode($requestId) . '/download', ['scope' => $scope, 'companySlug' => $companySlug]),
            $sink,
            'subject export download',
        );
    }

    /**
     * Force a queued subject export.
     */
    public function force(string $requestId, string $companySlug): SubjectExportResponse
    {
        return SubjectExportResponse::fromPayload($this->http->object('POST', '/api/v1/admin/subject-exports/' . rawurlencode($requestId) . '/force', ['companySlug' => $companySlug], null));
    }
}
