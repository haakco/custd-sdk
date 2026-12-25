<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

/**
 * Configuration for OrgDBRouter.
 */
final readonly class OrgDBRouterConfig
{
    /**
     * @param null|callable(string):string $keyForOrganisation Maps an organisation ID to a Hosting database key.
     * @param null|callable():int $clock Returns current Unix timestamp in seconds.
     */
    public function __construct(
        public string $dir = '',
        public int $idleTtlSeconds = OrgDBRouter::DEFAULT_IDLE_TTL_SECONDS,
        public int $refreshIntervalSeconds = 0,
        public mixed $keyForOrganisation = null,
        public mixed $clock = null,
    ) {
    }

    /** Production defaults for OrgDBRouter. */
    public static function defaults(): self
    {
        return new self(
            dir: OrgDBRouter::resolveDir(''),
            idleTtlSeconds: OrgDBRouter::DEFAULT_IDLE_TTL_SECONDS,
            refreshIntervalSeconds: OrgDBRouter::DEFAULT_REFRESH_INTERVAL_SECONDS,
        );
    }
}
