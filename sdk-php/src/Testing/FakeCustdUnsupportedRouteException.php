<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * Thrown when a test calls an HTTP method/path that FakeCustd does not implement.
 */
final class FakeCustdUnsupportedRouteException extends \RuntimeException
{
    public function __construct(
        public readonly string $method,
        public readonly string $path,
    ) {
        parent::__construct(sprintf('custd fake: unsupported route %s %s', $method, $path));
    }
}
