<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\SubjectExport\SubjectExportScope;

/**
 * SubjectExportClient queues, reads, cancels and downloads a tenant's subject exports. A downloaded bundle is the
 * subject's personal data: never log it or echo it into an error message. A system administrator names the tenant
 * with companySlug.
 */
final class SubjectExportClient
{
    use SubjectExportClientOperations;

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
}
