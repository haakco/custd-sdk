<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\AppNotifications\Client as AppNotificationsClient;
use HaakCo\Custd\Auth\ApplicationTokenVerifier;
use HaakCo\Custd\Auth\ApplicationTokenVerifierConfig;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files\Client as FilesClient;

/**
 * Single entry point for an application server's Custd capabilities:
 * environment identity, files, notifications, realtime, processing, audit, usage, authority, and token verification.
 */
final readonly class Client
{
    public FilesClient $files;
    public AppNotificationsClient $notifications;
    public AppRealtimeClient $realtime;
    public AppProcessingClient $processing;
    public AppAuditClient $audit;
    public AppUsageClient $usage;
    public AppAuthorityClient $authority;
    public AppTeamsClient $teams;
    public AppApiKeysClient $apiKeys;
    public AppEntitlementsClient $entitlements;
    public AppFeatureFlagsClient $featureFlags;
    public AppInboxClient $inbox;
    public AppWebhooksClient $webhooks;
    public AppJobsClient $jobs;
    public AppSearchClient $search;
    public AppImportsClient $imports;
    public AppPdfClient $pdf;

    /**
     * @param null|callable(string):array{status:int, body:string} $jwksHttpClient
     */
    public function __construct(
        CustdClient $client,
        public string $environmentId = '',
        public string $issuer = '',
        public string $applicationAudience = '',
        public string $applicationNativeAudience = '',
        public string $jwksUrl = '',
        private mixed $jwksHttpClient = null,
    ) {
        $adminApps = $client->adminApps();
        $this->files = $client->files();
        $this->notifications = $client->appNotifications();
        $this->realtime = new AppRealtimeClient($adminApps);
        $this->processing = new AppProcessingClient($adminApps);
        $this->audit = new AppAuditClient($adminApps, $this->environmentId);
        $this->usage = new AppUsageClient($adminApps, $this->environmentId);
        $this->authority = new AppAuthorityClient($client, $this->environmentId);
        $this->teams = new AppTeamsClient($adminApps, $this->environmentId);
        $this->apiKeys = new AppApiKeysClient($adminApps, $this->environmentId);
        $this->entitlements = new AppEntitlementsClient($adminApps, $this->environmentId);
        $this->featureFlags = new AppFeatureFlagsClient($adminApps, $this->environmentId);
        $this->inbox = new AppInboxClient($this->notifications, $this->environmentId);
        $this->webhooks = new AppWebhooksClient($this->notifications, $this->environmentId);
        $this->jobs = new AppJobsClient($this->notifications, $this->environmentId);
        $this->search = new AppSearchClient($adminApps, $this->environmentId);
        $this->imports = new AppImportsClient($adminApps, $this->environmentId);
        $this->pdf = new AppPdfClient($adminApps, $this->environmentId);
    }

    public function environmentId(): string
    {
        return $this->environmentId;
    }

    public function files(): FilesClient
    {
        return $this->files;
    }

    public function notifications(): AppNotificationsClient
    {
        return $this->notifications;
    }

    public function realtime(): AppRealtimeClient
    {
        return $this->realtime;
    }

    public function processing(): AppProcessingClient
    {
        return $this->processing;
    }

    public function audit(): AppAuditClient
    {
        return $this->audit;
    }

    public function usage(): AppUsageClient
    {
        return $this->usage;
    }

    public function authority(): AppAuthorityClient
    {
        return $this->authority;
    }

    public function teams(): AppTeamsClient
    {
        return $this->teams;
    }

    public function apiKeys(): AppApiKeysClient
    {
        return $this->apiKeys;
    }

    public function entitlements(): AppEntitlementsClient
    {
        return $this->entitlements;
    }

    public function featureFlags(): AppFeatureFlagsClient
    {
        return $this->featureFlags;
    }

    public function inbox(): AppInboxClient
    {
        return $this->inbox;
    }

    public function webhooks(): AppWebhooksClient
    {
        return $this->webhooks;
    }

    public function jobs(): AppJobsClient
    {
        return $this->jobs;
    }

    public function search(): AppSearchClient
    {
        return $this->search;
    }

    public function imports(): AppImportsClient
    {
        return $this->imports;
    }

    public function pdf(): AppPdfClient
    {
        return $this->pdf;
    }

    /**
     * Build an ApplicationTokenVerifier from this client's configured environment and optional overrides.
     *
     * @param null|callable(string):array{status:int, body:string} $jwksHttpClient
     * @param null|callable():int $clock
     */
    public function verifier(
        ?string $issuer = null,
        ?string $audience = null,
        ?string $environmentId = null,
        ?string $jwksUrl = null,
        int $keyRefreshIntervalSeconds = ApplicationTokenVerifierConfig::DEFAULT_KEY_REFRESH_INTERVAL_SECONDS,
        int $leewaySeconds = ApplicationTokenVerifierConfig::DEFAULT_LEEWAY_SECONDS,
        ?callable $jwksHttpClient = null,
        ?callable $clock = null,
    ): ApplicationTokenVerifier {
        $resolvedIssuer = trim($issuer ?? $this->issuer);
        $resolvedAudience = trim($audience ?? $this->applicationAudience);
        $resolvedEnvId = trim($environmentId ?? $this->environmentId);
        $missing = [];
        if ($resolvedIssuer === '') {
            $missing[] = 'issuer';
        }
        if ($resolvedAudience === '') {
            $missing[] = 'audience';
        }
        if ($resolvedEnvId === '') {
            $missing[] = 'environmentId';
        }
        if ($missing !== []) {
            throw new \InvalidArgumentException(
                'custd: application token verifier requires ' . implode(', ', $missing)
            );
        }

        $resolvedJwks = trim($jwksUrl ?? $this->jwksUrl);

        return new ApplicationTokenVerifier(new ApplicationTokenVerifierConfig(
            issuer: $resolvedIssuer,
            audience: $resolvedAudience,
            environmentId: $resolvedEnvId,
            jwksUrl: $resolvedJwks !== '' ? $resolvedJwks : null,
            keyRefreshIntervalSeconds: $keyRefreshIntervalSeconds,
            leewaySeconds: $leewaySeconds,
            jwksHttpClient: $jwksHttpClient ?? $this->jwksHttpClient,
            clock: $clock,
        ));
    }
}
