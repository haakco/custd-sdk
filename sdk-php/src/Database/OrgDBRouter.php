<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

use HaakCo\Custd\Auth\ApplicationPrincipal;

/**
 * Lazily opens, caches, hot-rotates, and evicts per-organisation database handles
 * backed by Hosting's live mounted database credentials directory.
 *
 * @template T
 */
final class OrgDBRouter
{
    public const DEFAULT_CREDENTIALS_DIR = '/run/hosting/databases';
    public const ENV_CREDENTIALS_DIR = 'HOSTING_DATABASE_CREDENTIALS_DIR';
    public const DEFAULT_IDLE_TTL_SECONDS = 300;
    public const DEFAULT_REFRESH_INTERVAL_SECONDS = 2;
    public const SCHEMA_VERSION = 1;
    private const KEY_PATTERN = '/^[a-z][a-z0-9_]{0,62}\z/';

    private string $dir;
    private int $idleTtlSeconds;
    private int $refreshIntervalSeconds;
    /** @var callable(string):string */
    private mixed $keyForOrganisation;
    /** @var callable():int */
    private mixed $clock;
    /** @var callable(OrgDatabaseCredential):T */
    private mixed $openFn;
    /** @var null|callable(T):void */
    private mixed $closeFn;

    private bool $closed = false;

    /**
     * @var array<string, array{handle:T, version:int, digest:string, lastUsed:int, checkedAt:int}>
     */
    private array $slots = [];

    /**
     * @param callable(OrgDatabaseCredential):T $openFn
     * @param null|callable(T):void $closeFn
     */
    public function __construct(
        OrgDBRouterConfig $config,
        callable $openFn,
        ?callable $closeFn = null,
    ) {
        if ($config->idleTtlSeconds < 0) {
            throw new \InvalidArgumentException('custd: idle TTL must not be negative');
        }
        if ($config->refreshIntervalSeconds < 0) {
            throw new \InvalidArgumentException('custd: refresh interval must not be negative');
        }

        $this->dir = self::resolveDir($config->dir);
        $this->idleTtlSeconds = $config->idleTtlSeconds > 0
            ? $config->idleTtlSeconds
            : self::DEFAULT_IDLE_TTL_SECONDS;
        $this->refreshIntervalSeconds = $config->refreshIntervalSeconds;
        $this->keyForOrganisation = is_callable($config->keyForOrganisation)
            ? $config->keyForOrganisation
            : static function (string $organisationId): string {
                self::validateKey($organisationId);

                return $organisationId;
            };
        $this->clock = is_callable($config->clock) ? $config->clock : static fn (): int => time();
        $this->openFn = $openFn;
        $this->closeFn = $closeFn;
    }

    /**
     * @return array<string, mixed>
     */
    public function __debugInfo(): array
    {
        return [
            'dir' => $this->dir,
            'closed' => $this->closed,
            'cachedKeyCount' => count($this->slots),
        ];
    }

    public function __toString(): string
    {
        return sprintf('OrgDBRouter{dir="%s" closed=%s}', $this->dir, $this->closed ? 'true' : 'false');
    }

    /**
     * Validate that $key matches Hosting's strict key grammar (`^[a-z][a-z0-9_]{0,62}$`).
     *
     * @throws OrgDatabaseInvalidKeyException
     */
    public static function validateKey(string $key): void
    {
        if (preg_match(self::KEY_PATTERN, $key) !== 1) {
            throw new OrgDatabaseInvalidKeyException(sprintf('custd: invalid organisation database key: "%s"', $key));
        }
    }

    public static function resolveDir(string $dir): string
    {
        $trimmed = trim($dir);
        if ($trimmed !== '') {
            return $trimmed;
        }
        $envDir = getenv(self::ENV_CREDENTIALS_DIR);
        if (is_string($envDir) && trim($envDir) !== '') {
            return trim($envDir);
        }

        return self::DEFAULT_CREDENTIALS_DIR;
    }

    /**
     * Read and validate `<dir>/_meta.json` without leaking file contents.
     *
     * @throws OrgDatabaseUnavailableException
     */
    public static function readMeta(string $dir = ''): OrgDatabaseMeta
    {
        $resolved = self::resolveDir($dir);
        $path = $resolved . DIRECTORY_SEPARATOR . '_meta.json';
        $raw = @file_get_contents($path);
        if (!is_string($raw)) {
            throw new OrgDatabaseUnavailableException('custd: organisation database unavailable: read metadata failed');
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            throw new OrgDatabaseUnavailableException('custd: organisation database unavailable: invalid metadata payload');
        }

        return OrgDatabaseMeta::fromArray($decoded);
    }

    /** Read `<dir>/_meta.json` from this router's credentials directory. */
    public function meta(): OrgDatabaseMeta
    {
        return self::readMeta($this->dir);
    }

    /**
     * Return the database handle for `$principal->organisationId`, failing closed when missing.
     *
     * @return T
     */
    public function forPrincipal(?ApplicationPrincipal $principal): mixed
    {
        if ($principal === null || trim($principal->organisationId) === '') {
            throw new OrgDatabaseUnavailableException(
                'custd: organisation database unavailable: missing organisation principal'
            );
        }

        return $this->forOrganisation($principal->organisationId);
    }

    /**
     * Resolve $organisationId, verify the mounted credential file, and return a live handle.
     * Hot-swaps on credentialVersion or SHA-256 digest changes and fails closed if missing/corrupt.
     *
     * @return T
     */
    public function forOrganisation(string $organisationId): mixed
    {
        if ($this->closed) {
            throw new OrgDatabaseRouterClosedException('custd: organisation database router closed');
        }
        $key = $this->resolveKey($organisationId);
        $now = ($this->clock)();

        if (
            isset($this->slots[$key])
            && $this->refreshIntervalSeconds > 0
            && ($now - $this->slots[$key]['checkedAt']) < $this->refreshIntervalSeconds
        ) {
            $this->slots[$key]['lastUsed'] = $now;

            return $this->slots[$key]['handle'];
        }

        try {
            [$cred, $digest] = $this->readCredentialFile($key);
        } catch (\Throwable $error) {
            $this->evictKey($key, true);

            throw $error;
        }

        if (
            isset($this->slots[$key])
            && $this->slots[$key]['version'] === $cred->credentialVersion
            && hash_equals($this->slots[$key]['digest'], $digest)
        ) {
            $this->slots[$key]['lastUsed'] = $now;
            $this->slots[$key]['checkedAt'] = $now;

            return $this->slots[$key]['handle'];
        }

        try {
            $newHandle = ($this->openFn)($cred);
        } catch (\Throwable) {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: open handle for key "%s"',
                $key,
            ));
        }

        $hadOld = isset($this->slots[$key]);
        $oldHandle = $hadOld ? $this->slots[$key]['handle'] : null;

        $this->slots[$key] = [
            'handle' => $newHandle,
            'version' => $cred->credentialVersion,
            'digest' => $digest,
            'lastUsed' => $now,
            'checkedAt' => $now,
        ];

        if ($hadOld) {
            /** @var T $oldHandle */
            $this->closeHandle($oldHandle, true);
        }

        return $newHandle;
    }

    /**
     * Close and remove cached handles unused for longer than idleTtlSeconds; returns evicted count.
     */
    public function evictIdle(?int $now = null): int
    {
        $current = $now ?? ($this->clock)();
        $evicted = 0;
        foreach (array_keys($this->slots) as $key) {
            if (($current - $this->slots[$key]['lastUsed']) > $this->idleTtlSeconds) {
                $this->evictKey($key, true);
                $evicted++;
            }
        }

        return $evicted;
    }

    /** Close every cached handle and reject subsequent lookups. */
    public function close(): void
    {
        if ($this->closed) {
            return;
        }
        $this->closed = true;
        $slots = $this->slots;
        $this->slots = [];

        $firstError = null;
        foreach ($slots as $slot) {
            try {
                $this->closeHandle($slot['handle'], false);
            } catch (\Throwable $error) {
                $firstError ??= $error;
            }
        }
        if ($firstError !== null) {
            throw $firstError;
        }
    }

    /**
     * @return array{0:OrgDatabaseCredential, 1:string}
     */
    private function readCredentialFile(string $key): array
    {
        $path = $this->dir . DIRECTORY_SEPARATOR . $key . '.json';
        if (!is_file($path)) {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: credential file missing for key "%s"',
                $key,
            ));
        }
        $raw = @file_get_contents($path);
        if (!is_string($raw)) {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: read credential file for key "%s"',
                $key,
            ));
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: invalid credential json for key "%s"',
                $key,
            ));
        }

        return [OrgDatabaseCredential::fromArray($key, $decoded), hash('sha256', $raw, true)];
    }

    private function resolveKey(string $organisationId): string
    {
        if (trim($organisationId) === '') {
            throw new OrgDatabaseInvalidKeyException('custd: invalid organisation database key: empty organisation id');
        }
        $key = ($this->keyForOrganisation)($organisationId);
        self::validateKey($key);

        return $key;
    }

    private function evictKey(string $key, bool $ignoreErrors): void
    {
        if (!isset($this->slots[$key])) {
            return;
        }
        $handle = $this->slots[$key]['handle'];
        unset($this->slots[$key]);
        $this->closeHandle($handle, $ignoreErrors);
    }

    /**
     * @param T $handle
     */
    private function closeHandle(mixed $handle, bool $ignoreErrors): void
    {
        if ($this->closeFn === null) {
            return;
        }
        try {
            ($this->closeFn)($handle);
        } catch (\Throwable $error) {
            if (!$ignoreErrors) {
                throw $error;
            }
        }
    }
}
