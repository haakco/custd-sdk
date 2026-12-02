<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** What the environment's server-side app needs. A null database or bucket is not provisioned. */
final readonly class Declaration
{
    public function __construct(
        public Server $server,
        public ?Database $database = null,
        public ?Bucket $bucket = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $database = Fields::optionalObject($payload, 'database');
        $bucket = Fields::optionalObject($payload, 'bucket');

        return new self(
            Server::fromPayload(Fields::object($payload, 'server')),
            $database === null ? null : Database::fromPayload($database),
            $bucket === null ? null : Bucket::fromPayload($bucket),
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

        return $payload;
    }
}
