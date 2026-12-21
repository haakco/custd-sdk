<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

final readonly class Config
{
    public string $origin;

    public string $dsn;

    /** @param null|\Closure():float $clock Returns monotonic or unix seconds for token-bucket refill. */
    public function __construct(
        string $baseUrl,
        string $writeKey,
        public string $environment,
        public ?string $release = null,
        public ?string $repoRoot = null,
        public int $refillPerMinute = 20,
        public ?\Closure $clock = null,
        public bool $includeErrorMessage = false,
    ) {
        $url = parse_url($baseUrl);
        $local = in_array($url['host'] ?? '', ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'], true);
        if (! is_array($url) || ! isset($url['host'])
            || (($url['scheme'] ?? '') !== 'https' && ! (($url['scheme'] ?? '') === 'http' && $local))
            || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment'])
            || ! in_array($url['path'] ?? '', ['', '/'], true)
            || preg_match('/^site_pk_[A-Za-z0-9_-]{32,128}$/D', $writeKey) !== 1
            || preg_match('/^[a-zA-Z0-9._-]{1,64}$/D', $environment) !== 1
            || ($release !== null && preg_match('/^[a-zA-Z0-9@._+-]{1,200}$/D', $release) !== 1)
        ) {
            throw new \InvalidArgumentException('custd: invalid error capture configuration');
        }
        $authority = $url['host'].(isset($url['port']) ? ':'.$url['port'] : '');
        $this->origin = $url['scheme'].'://'.$authority;
        $this->dsn = $url['scheme'].'://'.$writeKey.'@'.$authority.'/api/v1/errors/1';
    }

    /**
     * Build configuration from CUSTD_ERROR_WRITE_KEY and CUSTD_API_URL when omitted.
     *
     * @param null|array<string, null|false|string> $env
     * @param null|\Closure():float $clock
     */
    public static function fromEnv(
        ?string $baseUrl = null,
        ?string $writeKey = null,
        ?string $environment = null,
        ?string $release = null,
        ?string $repoRoot = null,
        int $refillPerMinute = 20,
        ?\Closure $clock = null,
        bool $includeErrorMessage = false,
        ?array $env = null,
    ): self {
        $lookup = static function (string $name) use ($env): string {
            $value = $env !== null ? ($env[$name] ?? '') : getenv($name);

            return is_string($value) ? trim($value) : '';
        };
        $resolvedKey = trim($writeKey ?? '') !== '' ? trim((string) $writeKey) : $lookup('CUSTD_ERROR_WRITE_KEY');
        if ($resolvedKey === '') {
            throw new \InvalidArgumentException('custd: CUSTD_ERROR_WRITE_KEY is required');
        }
        $resolvedBaseUrl = trim($baseUrl ?? '') !== '' ? trim((string) $baseUrl) : $lookup('CUSTD_API_URL');
        $resolvedEnvironment = trim($environment ?? '') !== '' ? trim((string) $environment) : 'production';

        return new self(
            $resolvedBaseUrl,
            $resolvedKey,
            $resolvedEnvironment,
            $release,
            $repoRoot,
            $refillPerMinute,
            $clock,
            $includeErrorMessage,
        );
    }
}
