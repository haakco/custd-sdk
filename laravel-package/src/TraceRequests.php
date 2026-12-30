<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** The outermost middleware. The service provider adds it when CUSTD_TRACE_KEY is set. */
final class TraceRequests
{
    public function __construct(private readonly RequestTracer $tracer)
    {
    }

    public function handle(Request $request, \Closure $next): Response
    {
        $this->tracer->startRequest($request);
        try {
            $response = $next($request);
        } catch (\Throwable $error) {
            $this->tracer->finishRequest($request, $error);

            throw $error;
        }
        $this->tracer->finishRequest($request, $response);

        return $response;
    }

    /** Laravel calls this after it has sent the response. */
    public function terminate(): void
    {
        $this->tracer->send();
    }
}
