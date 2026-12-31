<?php

declare(strict_types=1);

namespace HaakCo\Custd\Workflows;

/** The answer to send. $body is JSON. */
final readonly class CallResponse
{
    public const HEADERS = ['Content-Type' => 'application/json', 'Cache-Control' => 'no-store'];

    /** @param array<string, string> $headers */
    public function __construct(
        public int $status,
        public string $body,
        public array $headers = self::HEADERS,
    ) {
    }

    /** @internal */
    public static function json(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }
}
