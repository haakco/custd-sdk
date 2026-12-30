<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tracing;

/**
 * Stops sending for 30 seconds after a failed or slow send, so that requests do not each wait for a server that does not answer.
 * PHP-FPM forgets everything when a request ends, so there the time of the failure is also kept as the modification
 * time of an empty file. A file that cannot be used means only that the next request tries again.
 */
final class SendPause
{
    private const SECONDS = 30;

    private const NS = 1_000_000_000;

    private ?int $failedAtNs = null;

    public function __construct(private readonly ?string $marker = null, private readonly int $seconds = self::SECONDS)
    {
    }

    /**
     * The marker for this runtime, or null when the process outlives a request and remembers by itself.
     *
     * @param array<array-key, mixed> $server $_SERVER
     */
    public static function markerFor(#[\SensitiveParameter] string $key, string $sapi, array $server): ?string
    {
        if ($sapi === 'cli' || ($server['FRANKENPHP_WORKER'] ?? false)) {
            return null;
        }

        // Each key and each system user has its own file: a refused key must not stop another application.
        return sys_get_temp_dir().'/custd-trace-pause-'.hash('sha256', self::user().':'.$key);
    }

    public function isOn(int $nowNs): bool
    {
        if ($this->failedAtNs !== null && $this->covers($this->failedAtNs, $nowNs)) {
            return true;
        }

        return self::quietly(fn (): bool => $this->hasOwnMarker()
            && $this->covers((int) filemtime((string) $this->marker) * self::NS, $nowNs));
    }

    public function start(int $nowNs): void
    {
        $this->failedAtNs = $nowNs;
        self::quietly(fn (): bool => $this->marker !== null
            && ($this->hasOwnMarker() || (! is_link($this->marker) && ! file_exists($this->marker)))
            && touch($this->marker, intdiv($nowNs, self::NS)));
    }

    /** A time in the future is not a failure that this SDK saw. */
    private function covers(int $failedAtNs, int $nowNs): bool
    {
        return $nowNs >= $failedAtNs && $nowNs - $failedAtNs < $this->seconds * self::NS;
    }

    /** A link, or a file of another user, is not ours to read or to change. */
    private function hasOwnMarker(): bool
    {
        if ($this->marker === null) {
            return false;
        }
        clearstatcache(true, $this->marker);

        return ! is_link($this->marker) && is_file($this->marker)
            && (self::user() === null || fileowner($this->marker) === self::user());
    }

    /** Null when PHP was built without the posix extension. */
    private static function user(): ?int
    {
        return function_exists('posix_geteuid') ? posix_geteuid() : null;
    }

    /**
     * File functions warn, for example about a folder outside open_basedir, and an application may turn that into an exception.
     *
     * @param \Closure():bool $step
     */
    private static function quietly(\Closure $step): bool
    {
        set_error_handler(static fn (): bool => true);
        try {
            return $step();
        } finally {
            restore_error_handler();
        }
    }
}
