<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\Audit\AuditEventQuery;
use HaakCo\Custd\Admin\Audit\AuditExportFormat;

/**
 * AuditClient reads the tenant or global audit trail, exports it, and reads a reporting pack's audit events. The
 * DTOs carry only the fields the server documents, so a field the server adds later is never passed on
 * unreviewed. Every event's eventId must be a UUID.
 */
final class AuditClient
{
    use AuditClientOperations;

    private const FORMATS = [AuditExportFormat::CSV, AuditExportFormat::JSON];

    private readonly ApiHttp $http;

    /** @var string|callable():string Bearer token, or a provider run per request. */
    private readonly mixed $token;

    public function __construct(
        private readonly string $baseUrl,
        string|callable $token,
        private readonly mixed $transport = null,
    ) {
        $this->token = $token;
        $this->http = new ApiHttp($baseUrl, $token, $transport);
    }

    /**
     * Stream the filtered audit trail as csv or json into `$sink` as it arrives, undecoded. The query's limit
     * and cursor are not sent: an export is bounded by the server.
     *
     * @param resource $sink A writable stream, such as an opened file.
     * @param AuditExportFormat::* $format
     */
    public function exportEvents(mixed $sink, AuditEventQuery $query = new AuditEventQuery(), string $format = AuditExportFormat::JSON): StreamedDownload
    {
        if (!in_array($format, self::FORMATS, true)) {
            throw new \InvalidArgumentException('custd: audit export format must be csv or json');
        }

        return Http::streamRequest(
            $this->baseUrl,
            $this->token,
            $this->transport,
            'GET',
            ApiHttp::withQuery('/audit/events/export', $query->filters() + ['format' => $format]),
            $sink,
        );
    }
}
