<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\AppPlan;
use HaakCo\Custd\Admin\App\AppPlanListResponse;
use HaakCo\Custd\Admin\App\EntitlementCheckRequest;
use HaakCo\Custd\Admin\App\EntitlementCheckResponse;
use HaakCo\Custd\Admin\App\OrgPlanView;
use HaakCo\Custd\Admin\App\UpsertOrgPlanRequest;
use HaakCo\Custd\Admin\App\UpsertPlanRequest;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

/**
 * Plans, organisation subscriptions, and cached fail-open entitlement checks.
 */
final class AppEntitlementsClient
{
    /** @var array<string, array{response: EntitlementCheckResponse, expiresAt: float}> */
    private array $cache = [];

    /** @var callable():float */
    private $clock;

    /**
     * @param null|callable():float $clock
     */
    public function __construct(
        private readonly AdminAppClient $apps,
        private readonly string $environmentId = '',
        ?callable $clock = null,
    ) {
        $this->clock = $clock ?? static fn (): float => microtime(true);
    }

    public function listPlans(): AppPlanListResponse
    {
        return $this->apps->listEnvironmentPlans($this->requireEnv('entitlements.listPlans'));
    }

    public function upsertPlan(string $planKey, UpsertPlanRequest $request): AppPlan
    {
        return $this->apps->upsertEnvironmentPlan($this->requireEnv('entitlements.upsertPlan'), $planKey, $request);
    }

    public function deletePlan(string $planKey): void
    {
        $this->apps->deleteEnvironmentPlan($this->requireEnv('entitlements.deletePlan'), $planKey);
    }

    public function getOrgPlan(string $organisationId): OrgPlanView
    {
        return $this->apps->getEnvironmentOrgPlan($this->requireEnv('entitlements.getOrgPlan'), $organisationId);
    }

    public function upsertOrgPlan(string $organisationId, UpsertOrgPlanRequest $request): OrgPlanView
    {
        return $this->apps->upsertEnvironmentOrgPlan(
            $this->requireEnv('entitlements.upsertOrgPlan'),
            $organisationId,
            $request,
        );
    }

    public function check(
        string $organisationId,
        EntitlementCheckRequest $request = new EntitlementCheckRequest(),
    ): EntitlementCheckResponse {
        return $this->apps->checkEnvironmentOrgEntitlement(
            $this->requireEnv('entitlements.check'),
            $organisationId,
            $request,
        );
    }

    /**
     * Cached fail-open entitlement check honoring cacheTtlSeconds.
     * If Custd is slow or unreachable, returns stale cached decision or fails open
     * so a paying customer is never locked out.
     */
    public function checkCached(
        string $organisationId,
        EntitlementCheckRequest $request = new EntitlementCheckRequest(),
    ): EntitlementCheckResponse {
        $key = implode('|', [
            $this->environmentId,
            $organisationId,
            $request->feature ?? '',
            $request->limitKey ?? '',
            $request->currentUsage === null ? '' : (string) $request->currentUsage,
            $request->writeOperation === null ? '' : ($request->writeOperation ? '1' : '0'),
        ]);
        $now = ($this->clock)();
        $cached = $this->cache[$key] ?? null;
        if ($cached !== null && $now < $cached['expiresAt']) {
            return $cached['response'];
        }

        try {
            $response = $this->check($organisationId, $request);
        } catch (\Throwable) {
            if ($cached !== null) {
                return $cached['response'];
            }

            return new EntitlementCheckResponse(
                allowed: true,
                cacheTtlSeconds: 0,
                planKey: '',
                reason: 'fail_open_unavailable',
                status: 'unknown',
            );
        }

        if ($response->cacheTtlSeconds > 0) {
            $this->cache[$key] = ['response' => $response, 'expiresAt' => $now + (float) $response->cacheTtlSeconds];
        }

        return $response;
    }

    public function may(string $organisationId, string $feature): bool
    {
        return $this->checkCached($organisationId, new EntitlementCheckRequest(feature: $feature))->allowed;
    }

    public function clearCache(): void
    {
        $this->cache = [];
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
