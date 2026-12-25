<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Admin\App\AppPrincipalAuthorityDecision;
use HaakCo\Custd\Admin\App\AppPrincipalAuthorityRequest;
use HaakCo\Custd\Auth\ApplicationAuthorityDecision;
use HaakCo\Custd\Auth\ApplicationAuthorityRequest;
use HaakCo\Custd\CustdClient;

/**
 * Online authority checks for application access tokens and principals.
 */
final readonly class AppAuthorityClient
{
    public function __construct(
        private CustdClient $client,
        private string $environmentId = '',
    ) {
    }

    /** Check current authority for an application access token via POST /oauth/authority-check. */
    public function checkToken(ApplicationAuthorityRequest $request): ApplicationAuthorityDecision
    {
        return $this->client->checkApplicationAuthority($request);
    }

    /** Check a principal's authority for an app using the server credential. */
    public function checkPrincipal(string $slug, AppPrincipalAuthorityRequest $request): AppPrincipalAuthorityDecision
    {
        return $this->client->adminApps()->checkPrincipalAuthority($slug, $request);
    }

    /** Check a principal's authority for an environment using the server credential. */
    public function checkEnvironmentPrincipal(
        AppPrincipalAuthorityRequest $request,
        ?string $environmentId = null,
    ): AppPrincipalAuthorityDecision {
        $envId = trim($environmentId ?? $this->environmentId);
        if ($envId === '') {
            throw new \InvalidArgumentException('custd: environmentId is required for environment principal authority');
        }

        return $this->client->adminApps()->checkEnvironmentPrincipalAuthority($envId, $request);
    }
}
