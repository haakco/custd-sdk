<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

use HaakCo\Custd\ServerOrigin;

final readonly class Config
{
    public const DEFAULT_BASE_URL = 'https://custd.com';

    public const DEFAULT_SAMPLE = 0.01;

    public const DEFAULT_SLOW_MS = 500;

    /** The same words in every SDK, and never a part of the key. */
    public const INVALID_WARNING = 'custd: tracing is off, because the trace key or the server URL is not valid';

    public string $url;

    public ?string $release;

    public ?string $commit;

    /** @var \Closure():int Unix time in nanoseconds. */
    public \Closure $clock;

    /** @var \Closure():float From 0 up to but not including 1. */
    public \Closure $random;

    /** @var \Closure(int<1, max>):string As many random bytes as asked, in lower-case hexadecimal. */
    public \Closure $newId;

    /**
     * A malformed release or commit is left out, so a bad build variable never turns tracing off.
     *
     * @param string $key A Custd trace key, site_tk_. It is a server secret.
     * @param float $sample The part of all requests that is sent, 0 to 1.
     * @param int $slowMs Requests that take this long are always sent, and jobs that take 10 times this long.
     * @param null|\Closure():int $clock
     * @param null|\Closure():float $random
     * @param null|\Closure(int<1, max>):string $newId
     */
    public function __construct(
        #[\SensitiveParameter] public string $key,
        public string $serviceName,
        string $baseUrl = self::DEFAULT_BASE_URL,
        public ?string $environment = null,
        ?string $release = null,
        ?string $commit = null,
        public float $sample = self::DEFAULT_SAMPLE,
        public int $slowMs = self::DEFAULT_SLOW_MS,
        ?\Closure $clock = null,
        ?\Closure $random = null,
        ?\Closure $newId = null,
    ) {
        $server = ServerOrigin::parse($baseUrl);
        if ($server === null || preg_match('/^site_tk_[A-Za-z0-9_-]{48}$/D', $key) !== 1) {
            throw new \InvalidArgumentException(self::INVALID_WARNING);
        }
        $this->url = $server->url('/v1/traces');
        $this->release = preg_match('/^[a-zA-Z0-9@._+-]{1,200}$/D', $release ?? '') === 1 ? $release : null;
        $this->commit = preg_match('/^[0-9a-f]{7,40}$/iD', $commit ?? '') === 1 ? $commit : null;
        $this->clock = $clock ?? static fn (): int => (int) (microtime(true) * 1_000_000) * 1_000;
        $this->random = $random ?? static fn (): float => random_int(0, PHP_INT_MAX - 1) / PHP_INT_MAX;
        $this->newId = $newId ?? static fn (int $bytes): string => bin2hex(random_bytes($bytes));
    }

    /**
     * Read CUSTD_TRACE_KEY, CUSTD_TRACE_SAMPLE, CUSTD_TRACE_SLOW_MS and CUSTD_API_URL. Null without a key: tracing is off.
     * Throws when the key or the server URL is not valid.
     *
     * @param null|array<string, null|false|string> $env
     */
    public static function fromEnv(
        string $serviceName,
        ?string $environment = null,
        ?string $release = null,
        ?string $commit = null,
        ?array $env = null,
    ): ?self {
        $lookup = static function (string $name) use ($env): string {
            $value = $env !== null ? ($env[$name] ?? '') : getenv($name);

            return is_string($value) ? trim($value) : '';
        };
        $key = $lookup('CUSTD_TRACE_KEY');
        if ($key === '') {
            return null;
        }
        $baseUrl = $lookup('CUSTD_API_URL');

        return new self(
            $key,
            $serviceName,
            $baseUrl !== '' ? $baseUrl : self::DEFAULT_BASE_URL,
            $environment,
            $release,
            $commit,
            self::sampleFrom($lookup('CUSTD_TRACE_SAMPLE')),
            self::slowMsFrom($lookup('CUSTD_TRACE_SLOW_MS')),
        );
    }

    /** The value of CUSTD_TRACE_SAMPLE, or the default when it is not a number from 0 to 1. */
    public static function sampleFrom(?string $value): float
    {
        $text = trim($value ?? '');

        return is_numeric($text) && $text >= 0 && $text <= 1 ? (float) $text : self::DEFAULT_SAMPLE;
    }

    /** The value of CUSTD_TRACE_SLOW_MS, or the default when it is not a whole number above 0. */
    public static function slowMsFrom(?string $value): int
    {
        $text = trim($value ?? '');

        return preg_match('/^[1-9][0-9]{0,8}$/D', $text) === 1 ? (int) $text : self::DEFAULT_SLOW_MS;
    }
}
