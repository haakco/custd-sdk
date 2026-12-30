<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** The paths of health checks and metrics. They are asked often and say nothing about how an application runs. */
final class HealthPath
{
    public static function matches(string $path): bool
    {
        return preg_match('#^/(?:up/?|metrics/?|(?:health|ready|live)(?:z|/.*)?)$#D', $path) === 1;
    }
}
