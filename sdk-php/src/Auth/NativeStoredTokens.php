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

    /**
     * The format every Custd SDK shares; expiresAt is in whole Unix seconds.
     *
     * @return array{accessToken: string, refreshToken?: string, expiresAt: int}
     */
    public function serialise(): array
    {
        $refreshToken = $this->refreshToken === '' ? [] : ['refreshToken' => $this->refreshToken];

        return ['accessToken' => $this->accessToken] + $refreshToken + ['expiresAt' => (int) $this->expiresAt];
    }

    /**
     * Read the shared format and what each SDK stored up to v3.203.0: JavaScript kept
     * milliseconds, PHP and Python kept fractions of a second and Rust used its own names.
     * Returns null for a credential that cannot be read.
     *
     * @param array<string, mixed> $payload
     */
    public static function fromArray(array $payload): ?self
    {
        $accessToken = $payload['accessToken'] ?? $payload['access_token'] ?? null;
        $refreshToken = $payload['refreshToken'] ?? $payload['refresh_token'] ?? '';
        $expiresAt = $payload['expiresAt'] ?? $payload['expires_at_unix'] ?? null;
        $expiresAtMs = $payload['expiresAtMs'] ?? null;
        if ($expiresAt === null && is_numeric($expiresAtMs)) {
            $expiresAt = $expiresAtMs / 1000;
        }
        if (!is_string($accessToken) || $accessToken === '' || !is_string($refreshToken) || !is_numeric($expiresAt)) {
            return null;
        }

        return new self($accessToken, $refreshToken, floor((float) $expiresAt));
    }
}
