<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Custd\SignIns;
use Closure;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\CustdClient;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Checks the Custd sign-in. After it, `$request->user()` is the verified {@see ApplicationPrincipal}. */
final class SignedIn
{
    public function __construct(
        private readonly CustdClient $custd,
        private readonly SignIns $signIns,
    ) {
    }

    public function handle(Request $request, Closure $next): Response
    {
        $person = $this->signIns->verify($this->custd, $request->bearerToken() ?? '');
        if ($person === null) {
            abort(401, 'unauthorized');
        }
        $request->setUserResolver(static fn (): ApplicationPrincipal => $person);

        return $next($request);
    }
}
