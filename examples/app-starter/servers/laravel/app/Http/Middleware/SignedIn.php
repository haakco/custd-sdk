<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\CustdClient;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Checks the Custd sign-in. After it, `$request->user()` is the verified {@see ApplicationPrincipal}. */
final class SignedIn
{
    public function __construct(private readonly CustdClient $custd)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        try {
            $person = $this->custd->app()->verifier()->verify($request->bearerToken() ?? '');
        } catch (\Throwable) {
            abort(401, 'unauthorized');
        }
        $request->setUserResolver(static fn (): ApplicationPrincipal => $person);

        return $next($request);
    }
}
