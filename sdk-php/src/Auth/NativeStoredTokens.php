<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/** NativeStoredTokens is one native client's stored tokens. The refresh token rotates on every exchange. */
final readonly class NativeStoredTokens
{
    public function __construct(
        public string $accessToken,
        public string $refreshToken,
        public float $expiresAt,
    ) {
    }

    /** @return array{accessToken: string, refreshToken: string, expiresAt: float} */
    public function serialise(): array
    {
        return [
            'accessToken' => $this->accessToken,
            'refreshToken' => $this->refreshToken,
            'expiresAt' => $this->expiresAt,
        ];
    }

    /** @param array<string, mixed> $payload */
    public static function fromArray(array $payload): self
    {
        return new self(
            (string) ($payload['accessToken'] ?? ''),
            (string) ($payload['refreshToken'] ?? ''),
            (float) ($payload['expiresAt'] ?? 0),
        );
    }
}
