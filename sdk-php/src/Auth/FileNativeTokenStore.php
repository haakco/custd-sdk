<?php

declare(strict_types=1);

namespace HaakCo\Custd\Auth;

/**
 * FileNativeTokenStore keeps tokens in one JSON file holding every account, written owner-only
 * (0600) under an exclusive lock. The parent directory is created owner-only when missing. A
 * missing or unreadable file reads as signed out.
 */
final class FileNativeTokenStore implements NativeTokenStore
{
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

    /** @return array<string, array<string, mixed>> */
    private function read(): array
    {
        if (!is_file($this->path)) {
            return [];
        }
        $raw = file_get_contents($this->path);
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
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
     * @param callable(array<string, array<string, mixed>>): array<string, array<string, mixed>> $change
     */
    private function mutate(callable $change): void
    {
        $directory = dirname($this->path);
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new \RuntimeException('custd: cannot create the token store directory ' . $directory);
        }
        $handle = fopen($this->path, 'c+');
        if ($handle === false) {
            throw new \RuntimeException('custd: cannot open the token store ' . $this->path);
        }
        try {
            if (!flock($handle, LOCK_EX)) {
                throw new \RuntimeException('custd: cannot lock the token store ' . $this->path);
            }
            chmod($this->path, 0600);
            $entries = $change($this->readLocked($handle));
            rewind($handle);
            ftruncate($handle, 0);
            fwrite($handle, json_encode($entries, JSON_THROW_ON_ERROR));
            fflush($handle);
            flock($handle, LOCK_UN);
        } finally {
            fclose($handle);
        }
    }

    /**
     * @param resource $handle
     * @return array<string, array<string, mixed>>
     */
    private function readLocked($handle): array
    {
        rewind($handle);
        $raw = stream_get_contents($handle);
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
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
}
