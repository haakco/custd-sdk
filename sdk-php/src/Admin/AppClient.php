<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\App\AppRealtimeGrant;
use HaakCo\Custd\Admin\App\AppRealtimeGrantRequest;
use HaakCo\Custd\Admin\App\AppRealtimePublishBatch;
use HaakCo\Custd\Admin\App\AppRealtimePublishResult;
use HaakCo\Custd\Admin\App\AppRealtimeStatus;

/**
 * AppClient creates and operates the tenant's hosted applications: their sign-in, deploy and server credentials and
 * pause state. An app's own server also uses it, with an app server credential, to record its audit events and usage.
 */
final class AppClient
{
    use ApiClient;
    use AppClientOperations;

    /**
     * Publish channel revision changes for the app. Call it with the app's server credential holding
     * apps.realtime.publish.
     */
    public function publishRealtimeChanges(string $slug, AppRealtimePublishBatch $batch): AppRealtimePublishResult
    {
        return AppRealtimePublishResult::fromPayload($this->http->object('POST', '/api/v1/app-realtime/' . rawurlencode($slug) . '/changes', [], $batch->serialise()));
    }

    /**
     * Mint a short-lived listen-only grant for up to 16 channels. Call it with the app's server credential holding
     * apps.realtime.publish and hand the grant to the client.
     */
    public function createRealtimeGrant(string $slug, AppRealtimeGrantRequest $request): AppRealtimeGrant
    {
        return AppRealtimeGrant::fromPayload($this->http->object('POST', '/api/v1/app-realtime/' . rawurlencode($slug) . '/grants', [], $request->serialise()));
    }

    /**
     * Read visible realtime live-update state for the app. Callable with an app server credential holding
     * apps.realtime.publish or by a signed-in member allowed to read the app.
     */
    public function getRealtimeStatus(string $slug): AppRealtimeStatus
    {
        return AppRealtimeStatus::fromPayload($this->http->object('GET', '/api/v1/app-realtime/' . rawurlencode($slug) . '/status', [], null));
    }
}
