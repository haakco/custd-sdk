<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\AdminProblemException;
use HaakCo\Custd\Admin\AdminWorkflowException;
use HaakCo\Custd\Admin\App\AppPlan;
use HaakCo\Custd\Admin\App\AppPlanListResponse;
use HaakCo\Custd\Admin\App\EntitlementCheckRequest;
use HaakCo\Custd\Admin\App\EntitlementCheckResponse;
use HaakCo\Custd\Admin\App\OrgPlanView;
use HaakCo\Custd\Admin\App\UpsertOrgPlanRequest;
use HaakCo\Custd\Admin\App\UpsertPlanRequest;
use HaakCo\Custd\Admin\AppClient as AdminAppClient;

/**
 * Plans, organisation subscriptions, and cached entitlement checks.
 */
final class AppEntitlementsClient
{
    private const int MAX_CACHED = 10_000;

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
     * Cached entitlement check honoring cacheTtlSeconds.
     * On non-429 4xx HTTP errors (for example 401/403 revoked keys) or local validation errors,
     * never serves cache and throws immediately. On transient availability failures (network
     * errors, timeouts, HTTP 429 or 5xx), returns a previously cached allow with reason
     * "stale_cache_unavailable". Without one it throws: an expired denial says nothing about now.
     * The cache holds at most 10,000 decisions.
     */
    public function checkCached(
        string $organisationId,
        EntitlementCheckRequest $request = new EntitlementCheckRequest(),
    ): EntitlementCheckResponse {
        $this->requireEnv('entitlements.check');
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
        } catch (\Throwable $error) {
            if (!self::isTransientEntitlementError($error)) {
                unset($this->cache[$key]);
                throw $error;
            }
            if ($cached !== null && $cached['response']->allowed) {
                $stale = $cached['response'];

                return new EntitlementCheckResponse(
                    allowed: $stale->allowed,
                    cacheTtlSeconds: $stale->cacheTtlSeconds,
                    planKey: $stale->planKey,
                    reason: 'stale_cache_unavailable',
                    status: $stale->status,
                    limit: $stale->limit,
                    remaining: $stale->remaining,
                );
            }

            throw $error;
        }

        if ($response->cacheTtlSeconds > 0) {
            unset($this->cache[$key]);
            $this->makeRoom($now);
            $this->cache[$key] = ['response' => $response, 'expiresAt' => $now + (float) $response->cacheTtlSeconds];
        }

        return $response;
    }

    /** Drops expired decisions when the cache is full, then the oldest one. */
    private function makeRoom(float $now): void
    {
        if (count($this->cache) < self::MAX_CACHED) {
            return;
        }
        $this->cache = array_filter($this->cache, static fn (array $entry): bool => $now < $entry['expiresAt']);
        if (count($this->cache) >= self::MAX_CACHED) {
            unset($this->cache[array_key_first($this->cache)]);
        }
    }

    public function may(string $organisationId, string $feature): bool
    {
        return $this->checkCached($organisationId, new EntitlementCheckRequest(feature: $feature))->allowed;
    }

    public function clearCache(): void
    {
        $this->cache = [];
    }

    private static function isTransientEntitlementError(\Throwable $error): bool
    {
        if ($error instanceof \InvalidArgumentException) {
            return false;
        }
        if ($error instanceof AdminProblemException || $error instanceof AdminWorkflowException) {
            return $error->status === 429 || $error->status >= 500;
        }
        $code = (int) $error->getCode();
        if ($code >= 400 && $code < 600) {
            return $code === 429 || $code >= 500;
        }

        return true;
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
