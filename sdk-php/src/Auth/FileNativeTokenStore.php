<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * FileNativeTokenStore keeps tokens in one JSON file holding every account, written owner-only
 * (0600). A change replaces the whole file at once, so a reader sees the old file or the new one
 * and a crash loses nothing. The parent directory is created owner-only when missing; it also
 * holds the lock files. A missing or unreadable credential reads as signed out.
 */
final class FileNativeTokenStore implements NativeTokenStore, NativeTokenLocker
{
    private const POLL_MICROSECONDS = 50_000;

    public function __construct(private readonly string $path)
    {
    }

    public function load(string $account): ?NativeStoredTokens
    {
        $stored = $this->read()[$account] ?? null;

        return $stored === null ? null : NativeStoredTokens::fromArray($stored);
    }

    public function save(string $account, NativeStoredTokens $tokens): void
    {
        $this->mutate(static function (array $entries) use ($account, $tokens): array {
            $entries[$account] = $tokens->serialise();

            return $entries;
        });
    }

    public function clear(string $account): void
    {
        $this->mutate(static function (array $entries) use ($account): array {
            unset($entries[$account]);

            return $entries;
        });
    }

    public function lockAccount(string $account, float $waitSeconds = 60.0): \Closure
    {
        return $this->lockFile($this->path . '.' . hash('sha256', $account) . '.lock', $waitSeconds);
    }

    /** @return array<string, array<string, mixed>> */
    private function read(): array
    {
        if (!is_file($this->path)) {
            return [];
        }
        $raw = file_get_contents($this->path);
        $decoded = $raw === false ? null : json_decode($raw, true);
        if (!is_array($decoded)) {
            return [];
        }
        $entries = [];
        foreach ($decoded as $account => $stored) {
            if (is_array($stored)) {
                $entries[(string) $account] = $stored;
            }
        }

        return $entries;
    }

    /**
     * Confirm the token file (or its parent directory when absent) can be read and written before
     * spending a single-use refresh token or starting a sign-in flow.
     */
    public function assertWritable(): void
    {
        $target = $this->targetPath();
        if (file_exists($target)) {
            if (!is_file($target) || !is_readable($target) || !is_writable($target)) {
                throw new \RuntimeException('custd: cannot write the token store ' . $target);
            }

            return;
        }
        $directory = dirname($target);
        while (!file_exists($directory)) {
            $parent = dirname($directory);
            if ($parent === $directory) {
                throw new \RuntimeException('custd: cannot write the token store ' . $target);
            }
            $directory = $parent;
        }
        if (!is_dir($directory) || !is_writable($directory)) {
            throw new \RuntimeException('custd: cannot write the token store ' . $target);
        }
    }

    /**
     * @param callable(array<string, array<string, mixed>>): array<string, array<string, mixed>> $change
     */
    private function mutate(callable $change): void
    {
        $this->assertWritable();
        $inPlace = $this->canWriteInPlaceOnly();
        $release = $inPlace
            ? $this->lockExistingFile($this->targetPath(), 60.0)
            : $this->lockFile($this->path . '.lock', 60.0);
        try {
            if (is_file($this->path) && !is_readable($this->path)) {
                throw new \RuntimeException('custd: cannot read the token store ' . $this->path);
            }
            $contents = json_encode($change($this->read()), JSON_THROW_ON_ERROR);
            if ($inPlace) {
                $this->writeInPlace($this->targetPath(), $contents);
                return;
            }
            $this->replace($contents);
        } finally {
            $release();
        }
    }

    private function targetPath(): string
    {
        return is_link($this->path) ? (realpath($this->path) ?: $this->path) : $this->path;
    }

    private function canWriteInPlaceOnly(): bool
    {
        $target = $this->targetPath();
        return is_file($target) && is_writable($target) && !is_writable(dirname($target));
    }

    /** Write a new file beside the old one, then put it in its place; fall back in-place for single-file mounts. */
    private function replace(string $contents): void
    {
        $target = $this->targetPath();
        $temporary = $target . '.tmp';
        if (is_file($temporary)) {
            // Left by a process that died while it held the lock.
            unlink($temporary);
        }
        $handle = @fopen($temporary, 'xe');
        if ($handle === false) {
            if (is_file($target) && is_writable($target)) {
                $this->writeInPlace($target, $contents);
                return;
            }
            throw new \RuntimeException('custd: cannot write the token store ' . $target);
        }
        $written = chmod($temporary, 0600)
            && fwrite($handle, $contents) === strlen($contents)
            && fflush($handle)
            && fsync($handle);
        if (!fclose($handle) || !$written) {
            @unlink($temporary);
            throw new \RuntimeException('custd: cannot write the token store ' . $target);
        }
        if (!@rename($temporary, $target)) {
            @unlink($temporary);
            if (is_file($target) && is_writable($target)) {
                $this->writeInPlace($target, $contents);
                return;
            }
            throw new \RuntimeException('custd: cannot write the token store ' . $target);
        }
    }

    /** Fallback for single-file bind mounts where rename cannot replace the mount point or its directory is read-only. */
    private function writeInPlace(string $target, string $contents): void
    {
        $handle = fopen($target, 'cb');
        if ($handle === false) {
            throw new \RuntimeException('custd: cannot write the token store ' . $target);
        }
        $written = rewind($handle)
            && ftruncate($handle, 0)
            && fwrite($handle, $contents) === strlen($contents)
            && fflush($handle)
            && fsync($handle);
        if (!fclose($handle) || !$written) {
            throw new \RuntimeException('custd: cannot write the token store ' . $target);
        }
    }

    /** @return \Closure(): void */
    private function lockExistingFile(string $path, float $waitSeconds): \Closure
    {
        $handle = fopen($path, 'cb');
        if ($handle === false) {
            throw new \RuntimeException('custd: cannot lock the token store ' . $path);
        }
        return $this->acquireFlock($handle, $path, $waitSeconds);
    }

    /** @return \Closure(): void */
    private function lockFile(string $path, float $waitSeconds): \Closure
    {
        $directory = dirname($path);
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new \RuntimeException('custd: cannot create the token store directory ' . $directory);
        }
        $handle = fopen($path, 'ce');
        if ($handle === false) {
            throw new \RuntimeException('custd: cannot open the token store lock ' . $path);
        }
        return $this->acquireFlock($handle, $path, $waitSeconds);
    }

    /**
     * @param resource $handle
     * @return \Closure(): void
     */
    private function acquireFlock($handle, string $path, float $waitSeconds): \Closure
    {
        $deadline = microtime(true) + $waitSeconds;
        while (!flock($handle, LOCK_EX | LOCK_NB, $held)) {
            if ($held !== 1) {
                fclose($handle);
                throw new \RuntimeException('custd: cannot lock the token store ' . $path);
            }
            if (microtime(true) >= $deadline) {
                fclose($handle);
                throw new \RuntimeException('custd: another sign-in or token refresh for this app has not finished; try again');
            }
            usleep(self::POLL_MICROSECONDS);
        }

        // The system releases the lock when the file closes, which it also does when a process dies.
        return static function () use ($handle): void {
            fclose($handle);
        };
    }
}
