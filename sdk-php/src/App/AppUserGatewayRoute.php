<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

/** @internal One fixed route of the app-user gateway. */
final readonly class AppUserGatewayRoute
{
    public const MAX_BODY_BYTES = 1024 * 1024;

    /**
     * @param string $path "*" stands for one identifier.
     * @param \Closure(AppUserGatewayCall): (object|null) $run
     */
    public function __construct(
        public string $method,
        public string $path,
        public \Closure $run,
        public int $status = 200,
        public bool $imports = false,
        public int $maxBodyBytes = self::MAX_BODY_BYTES,
    ) {
    }

    /** The identifier in $path, "" when the route has none, or null when $path is another route. */
    public function match(string $method, string $path): ?string
    {
        $pattern = str_replace('\*', '([A-Za-z0-9_-]{1,128})', preg_quote($this->path, '~'));
        if ($method !== $this->method || preg_match("~\\A{$pattern}\\z~", $path, $match) !== 1) {
            return null;
        }

        return $match[1] ?? '';
    }
}
