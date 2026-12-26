<?php

declare(strict_types=1);

namespace HaakCo\Custd\Testing;

/**
 * One HTTP request handled by FakeCustd.
 */
final readonly class FakeRecordedRequest
{
    /**
     * @param array<string, string> $headers
     * @param array<string, mixed>|string|null $body
     */
    public function __construct(
        public string $method,
        public string $url,
        public string $path,
        public array $headers,
        public array|string|null $body,
    ) {
    }
}
