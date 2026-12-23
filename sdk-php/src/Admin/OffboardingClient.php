<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

/**
 * OffboardingClient owns a tenant's offboarding: the delayed schedule, and the one-off request
 * through preview, export, streamed download, acknowledgement and the destructive execute, with its receipt.
 * A schedule body names tenantSlug, which the server checks against the authenticated client.
 */
final class OffboardingClient
{
    use OffboardingClientOperations;

    private readonly ApiHttp $http;

    /** @var string|callable():string */
    private readonly mixed $token;

    /** @param string|callable():string $token Bearer token, or a provider run per request. */
    public function __construct(
        private readonly string $baseUrl,
        string|callable $token,
        private readonly mixed $transport = null,
    ) {
        $this->token = $token;
        $this->http = new ApiHttp($baseUrl, $token, is_callable($transport) ? $transport : null);
    }

    /**
     * Stream the export into `$sink` as it arrives, then verify its length and SHA-256 checksum against
     * the server's Content-Length and X-Checksum-SHA256. A mismatch throws after the bytes were written,
     * so discard the sink's contents on any exception.
     *
     * @param resource $sink A writable stream, such as an opened file.
     */
    public function download(string $requestUuid, mixed $sink): StreamedDownload
    {
        return Http::verifiedDownload(
            $this->baseUrl,
            $this->token,
            is_callable($this->transport) ? $this->transport : null,
            '/offboarding/requests/' . rawurlencode($requestUuid) . '/download',
            $sink,
            'offboarding download',
        );
    }
}
