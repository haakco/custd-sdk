<?php

declare(strict_types=1);

namespace App\Custd;

use HaakCo\Custd\App\AppUserGateway;
use HaakCo\Custd\App\AppUserGatewayImports;
use HaakCo\Custd\App\AppUserGatewayRequest;
use HaakCo\Custd\App\AppUserGatewayResponse;
use HaakCo\Custd\App\AppUserImportField;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\Auth\ApplicationTokenVerifier;
use HaakCo\Custd\CustdClient;

/**
 * Verifies tokens for the web app and, when configured, its native CLI/desktop audience, caching both the
 * ApplicationTokenVerifier instances (and their JWKS keys) and their matching AppUserGateway instances per
 * CustdClient so verification works identically with or without middleware and across long-lived worker requests.
 */
final class SignIns
{
    /** @var \WeakMap<CustdClient, list<array{verifier: ApplicationTokenVerifier, gateway: AppUserGateway}>> */
    private \WeakMap $entries;

    public function __construct(private readonly TaskImports $imports)
    {
        $this->entries = new \WeakMap();
    }

    public function verify(CustdClient $custd, string $token): ?ApplicationPrincipal
    {
        foreach ($this->entriesFor($custd) as $entry) {
            try {
                return $entry['verifier']->verify($token);
            } catch (\Throwable) {
                continue;
            }
        }

        return null;
    }

    public function handleGateway(CustdClient $custd, AppUserGatewayRequest $request): AppUserGatewayResponse
    {
        $entries = $this->entriesFor($custd);
        foreach ($entries as $entry) {
            try {
                $entry['verifier']->verify($request->bearerToken);

                return $entry['gateway']->handle($request);
            } catch (\Throwable) {
                continue;
            }
        }

        return $entries[0]['gateway']->handle($request);
    }

    /** @return list<array{verifier: ApplicationTokenVerifier, gateway: AppUserGateway}> */
    private function entriesFor(CustdClient $custd): array
    {
        if (isset($this->entries[$custd])) {
            return $this->entries[$custd];
        }

        $app = $custd->app();
        $imports = new AppUserGatewayImports(
            fields: [new AppUserImportField('title', 'string', required: true, label: 'Task title')],
            onCommitted: $this->imports->create(...),
            onUndone: $this->imports->delete(...),
        );

        $verifiers = [$app->verifier()];
        if ($app->applicationNativeAudience !== '') {
            $verifiers[] = $app->verifier(audience: $app->applicationNativeAudience);
        }

        $built = [];
        foreach ($verifiers as $verifier) {
            $built[] = [
                'verifier' => $verifier,
                'gateway' => new AppUserGateway($app, $imports, $verifier),
            ];
        }

        return $this->entries[$custd] = $built;
    }
}
