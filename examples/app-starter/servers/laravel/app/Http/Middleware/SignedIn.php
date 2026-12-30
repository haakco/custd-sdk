<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use HaakCo\Custd\Auth\ApplicationPrincipal;
use HaakCo\Custd\Auth\ApplicationTokenVerifier;
use HaakCo\Custd\CustdClient;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Checks the Custd sign-in. After it, `$request->user()` is the verified {@see ApplicationPrincipal}. */
final class SignedIn
{
    /** The request attribute with the verifier that accepted the token, for the gateway to check it with again. */
    public const VERIFIER = 'custd.verifier';

    public function __construct(private readonly CustdClient $custd)
    {
    }

    public function handle(Request $request, Closure $next): Response
    {
        foreach ($this->verifiers() as $verifier) {
            try {
                $person = $verifier->verify($request->bearerToken() ?? '');
            } catch (\Throwable) {
                continue;
            }
            $request->setUserResolver(static fn (): ApplicationPrincipal => $person);
            $request->attributes->set(self::VERIFIER, $verifier);

            return $next($request);
        }
        abort(401, 'unauthorized');
    }

    /**
     * Accepts the tokens of the web app and, when the app has them, of its command line tool and desktop app: Custd
     * gives native apps their own audience.
     *
     * @return \Generator<ApplicationTokenVerifier>
     */
    private function verifiers(): \Generator
    {
        $app = $this->custd->app();
        yield $app->verifier();
        if ($app->applicationNativeAudience !== '') {
            yield $app->verifier(audience: $app->applicationNativeAudience);
        }
    }
}
