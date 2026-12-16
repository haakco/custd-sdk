<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** What the environment's server-side app needs. A null database or bucket is not provisioned. */
final readonly class Declaration
{
    /** @param list<StorageVolume> $storage */
    public function __construct(
        public Server $server,
        public ?Database $database = null,
        public ?Bucket $bucket = null,
        public array $storage = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $database = Fields::optionalObject($payload, 'database');
        $bucket = Fields::optionalObject($payload, 'bucket');
        $storage = [];
        foreach (Fields::optionalObjects($payload, 'storage') ?? [] as $volume) {
            $storage[] = StorageVolume::fromPayload($volume);
        }

        return new self(
            Server::fromPayload(Fields::object($payload, 'server')),
            $database === null ? null : Database::fromPayload($database),
            $bucket === null ? null : Bucket::fromPayload($bucket),
            $storage,
        );
    }

    /** @return array<string, mixed> */
    public function serialise(): array
    {
        $payload = ['server' => $this->server->serialise()];
        if ($this->database !== null) {
            $payload['database'] = $this->database->serialise();
        }
        if ($this->bucket !== null) {
            $payload['bucket'] = $this->bucket->serialise();
        }
        if ($this->storage !== []) {
            $payload['storage'] = array_map(static fn (StorageVolume $volume): array => $volume->serialise(), $this->storage);
        }

        return $payload;
    }
}
