<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** What a request or a queued job was and how it ended. */
final readonly class Outcome
{
    private const UNMATCHED = 'unmatched';

    /** Any other method is the caller's own text, so it is sent as OpenTelemetry's _OTHER. */
    private const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'TRACE'];

    private function __construct(
        public SpanKind $kind,
        public string $name,
        public bool $hasFailed,
        public ?string $errorType,
        public ?string $method = null,
        public ?string $route = null,
        public ?int $statusCode = null,
    ) {
    }

    /**
     * @param ?string $route The template, such as /users/{user}, and never the address. Null when no route matched.
     * @param int $statusCode 500 for an exception that nothing handled.
     */
    public static function request(string $method, ?string $route, int $statusCode, ?string $errorType = null): self
    {
        $method = in_array($method, self::METHODS, true) ? $method : '_OTHER';
        $route = ($route ?? '') !== '' ? $route : self::UNMATCHED;

        return new self(SpanKind::Server, "$method $route", $statusCode >= 500, $errorType, $method, $route, $statusCode);
    }

    /** @param string $name The job's class, and never text that can hold a value. */
    public static function job(string $name, bool $hasFailed, ?string $errorType = null): self
    {
        return new self(SpanKind::Consumer, $name, $hasFailed, $errorType);
    }

    /** The class of an exception. The name PHP gives an anonymous class also holds a file path, which is left out. */
    public static function errorTypeOf(\Throwable $error): string
    {
        return explode("\0", $error::class, 2)[0];
    }
}
