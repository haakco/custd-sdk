<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\AppNotifications\Client as AppNotificationsClient;
use HaakCo\Custd\AppNotifications\DurableJob;
use HaakCo\Custd\AppNotifications\EnqueueJobRequest;
use HaakCo\Custd\AppNotifications\ListJobsResponse;
use HaakCo\Custd\AppNotifications\RotateSigningSecretRequest;
use HaakCo\Custd\AppNotifications\SigningSecretResponse;

final readonly class AppJobsClient
{
    public function __construct(
        private AppNotificationsClient $notifications,
        private string $environmentId = '',
    ) {
    }

    public function enqueue(EnqueueJobRequest $request): DurableJob
    {
        return $this->notifications->enqueueDurableJob($this->requireEnv('jobs.enqueue'), $request);
    }

    public function list(
        ?string $status = null,
        ?string $organisationId = null,
        ?string $jobKey = null,
        ?int $limit = null,
    ): ListJobsResponse {
        return $this->notifications->listDurableJobs(
            $this->requireEnv('jobs.list'),
            $status,
            $organisationId,
            $jobKey,
            $limit,
        );
    }

    public function get(string $jobId): DurableJob
    {
        return $this->notifications->getDurableJob($this->requireEnv('jobs.get'), $jobId);
    }

    public function cancel(string $jobId): DurableJob
    {
        return $this->notifications->cancelDurableJob($this->requireEnv('jobs.cancel'), $jobId);
    }

    public function retry(string $jobId): DurableJob
    {
        return $this->notifications->retryDurableJob($this->requireEnv('jobs.retry'), $jobId);
    }

    /** The secret that signs X-Custd-Job-Signature. Keep it on your server. */
    public function signingSecret(): SigningSecretResponse
    {
        return $this->notifications->getDurableJobSigningSecret($this->requireEnv('jobs.signingSecret'));
    }

    /**
     * Replaces the signing secret. The old one keeps signing X-Custd-Job-Signature-Previous for 24 hours, and
     * rotating again in that time is refused (409) unless `force` or `revokePrevious` is set.
     */
    public function rotateSigningSecret(?RotateSigningSecretRequest $request = null): SigningSecretResponse
    {
        return $this->notifications->rotateDurableJobSigningSecret(
            $this->requireEnv('jobs.rotateSigningSecret'),
            $request,
        );
    }

    private function requireEnv(string $operation): string
    {
        $envId = trim($this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException("custd: environmentId is required for {$operation}");
        }

        return $envId;
    }
}
