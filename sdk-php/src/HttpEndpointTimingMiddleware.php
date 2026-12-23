<?php

declare(strict_types=1);

namespace HaakCo\Custd;

/**
 * Laravel- and PSR-15-compatible HTTP middleware that records bounded server-side
 * endpoint timing without requiring framework packages at install time.
 */
final class HttpEndpointTimingMiddleware
{
    /** @var null|callable(mixed): ?string */
    private mixed $routeResolver;

    /** @var null|callable(mixed): ?array{dbQueries?:int, dbDurationMs?:int, slowestQueryMs?:int} */
    private mixed $dbMetricsResolver;

    /** @var null|callable(\Throwable): void */
    private mixed $onError;

    /**
     * @param null|string $companySlug Null uses the credential's own company; Custd refuses a different one.
     * @param null|callable(mixed): ?string $routeResolver
     * @param null|callable(mixed): ?array{dbQueries?:int, dbDurationMs?:int, slowestQueryMs?:int} $dbMetricsResolver
     * @param null|callable(\Throwable): void $onError
     */
    public function __construct(
        private readonly CustdClient $client,
        private readonly ?string $companySlug,
        private readonly string $service,
        private readonly ?string $environment = null,
        ?callable $routeResolver = null,
        ?callable $dbMetricsResolver = null,
        ?callable $onError = null,
    ) {
        $this->routeResolver = $routeResolver;
        $this->dbMetricsResolver = $dbMetricsResolver;
        $this->onError = $onError;
    }

    /** Laravel-compatible middleware entrypoint: `handle($request, $next)`. */
    public function handle(mixed $request, callable $next): mixed
    {
        return $this->measure($request, $next);
    }

    /** PSR-15-compatible middleware entrypoint: `process($request, $handler)`. */
    public function process(object $request, object $handler): object
    {
        if (!method_exists($handler, 'handle')) {
            throw new \InvalidArgumentException('custd: PSR-15 request handler must implement handle($request)');
        }

        $response = $this->measure($request, static fn (mixed $req): mixed => $handler->handle($req));
        if (!is_object($response)) {
            throw new \UnexpectedValueException('custd: PSR-15 handler must return a response object');
        }

        return $response;
    }

    private function measure(mixed $request, callable $next): mixed
    {
        $startedNs = hrtime(true);
        $response = null;
        $statusCode = 500;

        try {
            $response = $next($request);
            $statusCode = $this->extractStatusCode($response);

            return $response;
        } finally {
            $durationMs = max(0, (int) round((hrtime(true) - $startedNs) / 1_000_000));
            $this->emit($request, $statusCode, $durationMs);
        }
    }

    private function emit(mixed $request, int $statusCode, int $durationMs): void
    {
        $route = $this->resolveRoute($request);
        if ($route === null || trim($route) === '') {
            return;
        }

        $method = $this->resolveMethod($request);
        if ($method === '') {
            return;
        }

        try {
            $input = [
                'companySlug' => $this->companySlug,
                'service' => $this->service,
                'method' => $method,
                'route' => $route,
                'statusCode' => $statusCode,
                'durationMs' => $durationMs,
            ];
            if ($this->environment !== null && trim($this->environment) !== '') {
                $input['environment'] = $this->environment;
            }
            if ($this->dbMetricsResolver !== null) {
                $dbMetrics = ($this->dbMetricsResolver)($request);
                if (is_array($dbMetrics)) {
                    foreach (['dbQueries', 'dbDurationMs', 'slowestQueryMs'] as $field) {
                        if (array_key_exists($field, $dbMetrics)) {
                            $input[$field] = $dbMetrics[$field];
                        }
                    }
                }
            }
            $this->client->recordHttpEndpointTiming($input);
        } catch (\Throwable $error) {
            if ($this->onError !== null) {
                ($this->onError)($error);
            }
        }
    }

    private function resolveRoute(mixed $request): ?string
    {
        if ($this->routeResolver !== null) {
            $resolved = ($this->routeResolver)($request);

            return is_string($resolved) ? $resolved : null;
        }
        if (is_object($request) && method_exists($request, 'route')) {
            $route = $request->route();
            if (is_object($route) && method_exists($route, 'uri')) {
                $uri = $route->uri();

                return is_string($uri) ? $uri : null;
            }
        }

        return null;
    }

    private function resolveMethod(mixed $request): string
    {
        if (is_object($request)) {
            if (method_exists($request, 'getMethod')) {
                return (string) $request->getMethod();
            }
            if (method_exists($request, 'method')) {
                return (string) $request->method();
            }
        }

        return '';
    }

    private function extractStatusCode(mixed $response): int
    {
        if (is_object($response)) {
            if (method_exists($response, 'getStatusCode')) {
                return (int) $response->getStatusCode();
            }
            if (method_exists($response, 'status')) {
                return (int) $response->status();
            }
        }

        return 200;
    }
}
