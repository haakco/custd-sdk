<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/** One finished trace, ready to send. */
final readonly class Delivery
{
    /** @param array<string, string> $headers */
    public function __construct(public string $url, public array $headers, public string $body)
    {
    }
}
