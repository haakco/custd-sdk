<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

/**
 * One `<dir>/<key>.json` record in the Hosting live mounted database credentials directory.
 * Password and url are secrets and are always redacted in __debugInfo() and __toString().
 */
final readonly class OrgDatabaseCredential
{
    public function __construct(
        public int $schemaVersion,
        public string $key,
        public string $databaseUuid,
        public string $engine,
        public string $host,
        public int $port,
        public string $database,
        public string $user,
        #[\SensitiveParameter] public string $password,
        #[\SensitiveParameter] public string $url,
        public string $tlsCaPath = '',
        public int $credentialVersion = 0,
        public int $desiredGeneration = 0,
    ) {
    }

    /**
     * @param array<string, mixed> $decoded
     */
    public static function fromArray(string $expectedKey, array $decoded): self
    {
        $schemaVersion = $decoded['schemaVersion'] ?? null;
        if (!is_int($schemaVersion) || $schemaVersion !== OrgDBRouter::SCHEMA_VERSION) {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: unsupported schema version for key "%s"',
                $expectedKey,
            ));
        }

        $key = $decoded['key'] ?? null;
        if (!is_string($key) || $key !== $expectedKey) {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: credential key mismatch for key "%s"',
                $expectedKey,
            ));
        }

        $url = $decoded['url'] ?? null;
        if (!is_string($url) || trim($url) === '') {
            throw new OrgDatabaseUnavailableException(sprintf(
                'custd: organisation database unavailable: missing database url for key "%s"',
                $expectedKey,
            ));
        }

        return new self(
            schemaVersion: $schemaVersion,
            key: $key,
            databaseUuid: is_string($decoded['databaseUuid'] ?? null) ? $decoded['databaseUuid'] : '',
            engine: is_string($decoded['engine'] ?? null) ? $decoded['engine'] : '',
            host: is_string($decoded['host'] ?? null) ? $decoded['host'] : '',
            port: is_int($decoded['port'] ?? null) ? $decoded['port'] : 0,
            database: is_string($decoded['database'] ?? null) ? $decoded['database'] : '',
            user: is_string($decoded['user'] ?? null) ? $decoded['user'] : '',
            password: is_string($decoded['password'] ?? null) ? $decoded['password'] : '',
            url: $url,
            tlsCaPath: is_string($decoded['tlsCaPath'] ?? null) ? $decoded['tlsCaPath'] : '',
            credentialVersion: is_int($decoded['credentialVersion'] ?? null) ? $decoded['credentialVersion'] : 0,
            desiredGeneration: is_int($decoded['desiredGeneration'] ?? null) ? $decoded['desiredGeneration'] : 0,
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function __debugInfo(): array
    {
        return [
            'schemaVersion' => $this->schemaVersion,
            'key' => $this->key,
            'databaseUuid' => $this->databaseUuid,
            'engine' => $this->engine,
            'host' => $this->host,
            'port' => $this->port,
            'database' => $this->database,
            'user' => $this->user,
            'password' => '<redacted>',
            'url' => '<redacted>',
            'tlsCaPath' => $this->tlsCaPath,
            'credentialVersion' => $this->credentialVersion,
            'desiredGeneration' => $this->desiredGeneration,
        ];
    }

    public function __toString(): string
    {
        return sprintf(
            'OrgDatabaseCredential{key="%s" databaseUuid="%s" engine="%s" host="%s" port=%d database="%s" user="%s" credentialVersion=%d desiredGeneration=%d}',
            $this->key,
            $this->databaseUuid,
            $this->engine,
            $this->host,
            $this->port,
            $this->database,
            $this->user,
            $this->credentialVersion,
            $this->desiredGeneration,
        );
    }
}
