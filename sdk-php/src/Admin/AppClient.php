<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;
use HaakCo\Custd\Admin\App\AppRealtimeGrantRequest;
use HaakCo\Custd\Admin\App\AppRealtimePublishBatch;
use HaakCo\Custd\Admin\App\AppRealtimePublishResult;
use HaakCo\Custd\Admin\App\AppRealtimeStatus;
use HaakCo\Custd\Admin\App\ProcessingCsvExportRequest;
use HaakCo\Custd\Admin\App\ProcessingCsvExportResult;
use HaakCo\Custd\Path;

/**
 * AppClient creates and operates the tenant's hosted applications: their sign-in, deploy and server credentials and
 * pause state. An app's own server also uses it, with an app server credential, to record its audit events and usage.
 */
final class AppClient
{
    use ApiClient;
    use AppClientOperations;

    /** Default timeout (seconds) for publishRealtimeChanges so publishing never blocks an app write. */
    public const APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_SECONDS = 2.0;

    /**
     * Publish channel revision changes for the app. Call it with the app's server credential holding
     * apps.realtime.publish. Applies {@see APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_SECONDS} unless overridden.
     */
    public function publishRealtimeChanges(
        string $environmentId,
        AppRealtimePublishBatch $batch,
        ?float $timeoutSeconds = null,
    ): AppRealtimePublishResult {
        $timeout = $timeoutSeconds ?? self::APP_REALTIME_PUBLISH_DEFAULT_TIMEOUT_SECONDS;
        if ($timeout <= 0.0) {
            throw new \InvalidArgumentException('custd: publish timeout must be positive');
        }

        return AppRealtimePublishResult::fromPayload($this->http->object(
            'POST',
            '/api/v1/realtime/environments/' . rawurlencode($environmentId) . '/changes',
            [],
            $batch->serialise(),
            null,
            [],
            $timeout,
        ));
    }

    /**
     * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server credential holding
     * apps.realtime.publish and hand the grant to the client.
     */
    public function createRealtimeGrant(string $environmentId, AppRealtimeGrantRequest $request): AppRealtimeGrant
    {
        return AppRealtimeGrant::fromPayload($this->http->object('POST', '/api/v1/realtime/environments/' . rawurlencode($environmentId) . '/grants', [], $request->serialise()));
    }

    /**
     * Read visible realtime live-update state for the environment. Callable with an app server credential holding
     * apps.realtime.publish or by a signed-in member allowed to read the app.
     */
    public function getRealtimeStatus(string $environmentId): AppRealtimeStatus
    {
        return AppRealtimeStatus::fromPayload($this->http->object('GET', '/api/v1/realtime/environments/' . rawurlencode($environmentId) . '/status', [], null));
    }

    /**
     * Export rows as RFC-4180 CSV with optional formula neutralization.
     */
    public function exportProcessingCSV(
        string $environmentId,
        string $organisationId,
        ProcessingCsvExportRequest $request,
    ): ProcessingCsvExportResult {
        $path = '/api/v1/processing/environments/' . Path::segment($environmentId)
            . '/organisations/' . Path::segment($organisationId) . '/exports/csv';
        $response = $this->http->exchange(
            'POST',
            $path,
            json_encode($request->serialise(), JSON_THROW_ON_ERROR),
            ['Content-Type' => 'application/json'],
        );
        $csv = Http::successBody($response) ?? '';
        $contentType = 'text/csv; charset=utf-8';
        foreach ($response['headers'] as $name => $value) {
            if (strtolower($name) === 'content-type') {
                $contentType = $value;
                break;
            }
        }

        return new ProcessingCsvExportResult($contentType, $csv);
    }
}
