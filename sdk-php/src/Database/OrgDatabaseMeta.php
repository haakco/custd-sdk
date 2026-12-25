<?php

declare(strict_types=1);

namespace HaakCo\Custd\Database;

/**
 * Describes `<dir>/_meta.json` in the Hosting live mounted database credentials directory.
 */
final readonly class OrgDatabaseMeta
{
    /**
     * @param list<string> $keys
     */
    public function __construct(
        public int $schemaVersion,
        public int $desiredGeneration,
        public int $credentialRevision,
        public array $keys,
        public string $digest,
    ) {
    }

    /**
     * @param array<string, mixed> $decoded
     */
    public static function fromArray(array $decoded): self
    {
        $schemaVersion = $decoded['schemaVersion'] ?? null;
        if (!is_int($schemaVersion) || $schemaVersion !== OrgDBRouter::SCHEMA_VERSION) {
            throw new OrgDatabaseUnavailableException(
                'custd: organisation database unavailable: unsupported metadata schema version'
            );
        }

        $keys = [];
        if (is_array($decoded['keys'] ?? null)) {
            foreach ($decoded['keys'] as $item) {
                if (is_string($item)) {
                    $keys[] = $item;
                }
            }
        }

        return new self(
            schemaVersion: $schemaVersion,
            desiredGeneration: is_int($decoded['desiredGeneration'] ?? null) ? $decoded['desiredGeneration'] : 0,
            credentialRevision: is_int($decoded['credentialRevision'] ?? null) ? $decoded['credentialRevision'] : 0,
            keys: $keys,
            digest: is_string($decoded['digest'] ?? null) ? $decoded['digest'] : '',
        );
    }
}
