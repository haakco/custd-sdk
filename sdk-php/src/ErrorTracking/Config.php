<?php

declare(strict_types=1);

namespace HaakCo\Custd\ErrorTracking;

final readonly class Config
{
    public string $origin;

    public string $dsn;

    public ?string $commit;

    public ?string $repoPath;

    /**
     * A malformed commit or repository path is ignored, so a bad build variable never turns error tracking off.
     *
     * @param ?string $repoRoot Local folder that code file names are made relative to; files outside keep their base name.
     * @param null|\Closure():float $clock Returns monotonic or unix seconds for token-bucket refill.
     * @param ?string $commit The 7 to 40 hex character commit this application was built from. Never sent with relayed events.
     * @param ?string $repoPath Where $repoRoot lies in the repository, such as `services/api`, when it is not the repository's own root.
     */
    public function __construct(
        string $baseUrl,
        string $writeKey,
        public string $environment,
        public ?string $release = null,
        public ?string $repoRoot = null,
        public int $refillPerMinute = 20,
        public ?\Closure $clock = null,
        public bool $includeErrorMessage = false,
        ?string $commit = null,
        ?string $repoPath = null,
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
        $this->commit = preg_match('/^[0-9a-f]{7,40}$/iD', $commit ?? '') === 1 ? $commit : null;
        $folder = rtrim(trim($repoPath ?? ''), '/');
        $isRepositoryPath = preg_match('/^(?!(?:.*\/)?\.{1,2}(?:\/|$))(?:[A-Za-z0-9_.+\[\]-]+\/)*[A-Za-z0-9_.+\[\]-]+$/D', $folder) === 1;
        $this->repoPath = $isRepositoryPath ? $folder : null;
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
        ?string $commit = null,
        ?string $repoPath = null,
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
            $commit,
            $repoPath,
        );
    }
}
