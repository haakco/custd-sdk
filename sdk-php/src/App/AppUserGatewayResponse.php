<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** The gateway's answer to send. $body is JSON, or empty with status 204. */
final readonly class AppUserGatewayResponse
{
    public const HEADERS = ['Content-Type' => 'application/json', 'Cache-Control' => 'no-store'];

    /** @param array<string, string> $headers */
    public function __construct(
        public int $status,
        public string $body,
        public array $headers = self::HEADERS,
    ) {
    }
}
