<?php

declare(strict_types=1);

namespace HaakCo\Custd\ProjectSecrets;

use HaakCo\Custd\Fields;

/** Confirmation response when deleting a project secret and erasing its encrypted objects. */
final readonly class DeleteSecretResponse
{
    public function __construct(
        public bool $deleted,
        public string $secretId,
        public int $deletedObjects,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::boolean($payload, 'deleted'),
            Fields::string($payload, 'secretId'),
            Fields::integer($payload, 'deletedObjects'),
        );
    }
}
