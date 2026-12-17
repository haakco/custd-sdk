<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * The app's PostgreSQL database. migrationCommand runs once per release before it serves; a failed run keeps the
 * previous release serving. storageGib is the database server's data disk in whole GiB (1-1024); null omits it and
 * the server uses its default of 2.
 */
final readonly class Database
{
    /**
     * @param list<string> $extensions
     * @param list<string> $migrationCommand
     */
    public function __construct(
        public string $engine = 'postgres',
        public array $extensions = [],
        public array $migrationCommand = [],
        public bool $perOrganisation = false,
        public ?int $storageGib = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'engine'),
            Fields::optionalStrings($payload, 'extensions') ?? [],
            Fields::optionalStrings($payload, 'migrationCommand') ?? [],
            Fields::optionalBoolean($payload, 'perOrganisation') ?? false,
            Fields::optionalInteger($payload, 'storageGib'),
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['engine' => $this->engine];
        if ($this->extensions !== []) {
            $payload['extensions'] = $this->extensions;
        }
        if ($this->migrationCommand !== []) {
            $payload['migrationCommand'] = $this->migrationCommand;
        }
        if ($this->perOrganisation) {
            $payload['perOrganisation'] = true;
        }
        if ($this->storageGib !== null) {
            $payload['storageGib'] = $this->storageGib;
        }

        return $payload;
    }
}
