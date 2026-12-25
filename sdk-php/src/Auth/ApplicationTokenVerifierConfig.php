<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * Names the one application a server accepts tokens for. Issuer, audience, and environmentId are required.
 */
final readonly class ApplicationTokenVerifierConfig
{
    public const DEFAULT_KEY_REFRESH_INTERVAL_SECONDS = 900;
    public const DEFAULT_LEEWAY_SECONDS = 30;
    public const MAX_LEEWAY_SECONDS = 120;

    /**
     * @param null|callable(string):array{status:int, body:string} $jwksHttpClient Optional custom GET fetcher for JWKS.
     * @param null|callable():int $clock Optional clock returning Unix epoch seconds.
     */
    public function __construct(
        public string $issuer,
        public string $audience,
        public string $environmentId,
        public ?string $jwksUrl = null,
        public int $keyRefreshIntervalSeconds = self::DEFAULT_KEY_REFRESH_INTERVAL_SECONDS,
        public int $leewaySeconds = self::DEFAULT_LEEWAY_SECONDS,
        public mixed $jwksHttpClient = null,
        public mixed $clock = null,
    ) {
    }
}
