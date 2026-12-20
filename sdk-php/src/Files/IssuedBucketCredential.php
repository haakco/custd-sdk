<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Newly issued S3 bucket credential; secretAccessKey is returned once. */
final readonly class IssuedBucketCredential
{
    public function __construct(
        public string $credentialId,
        public string $accessKeyId,
        public string $secretAccessKey,
        public string $accessKeyHint,
        public string $state,
        public string $createdAt,
        public ?BucketConnection $connection = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $connection = Fields::optionalObject($payload, 'connection');

        return new self(
            Fields::string($payload, 'credentialId'),
            Fields::string($payload, 'accessKeyId'),
            Fields::string($payload, 'secretAccessKey'),
            Fields::string($payload, 'accessKeyHint'),
            Fields::string($payload, 'state'),
            Fields::string($payload, 'createdAt'),
            $connection !== null ? BucketConnection::fromPayload($connection) : null,
        );
    }
}
