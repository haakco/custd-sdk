<?php

declare(strict_types=1);

namespace HaakCo\Custd\Files;

use HaakCo\Custd\Fields;

/** Summary of a bucket access credential without secret material. */
final readonly class BucketCredentialSummary
{
    public function __construct(
        public string $uuid,
        public string $accessKeyHint,
        public string $state,
        public string $createdAt,
        public ?string $activatedAt,
        public ?string $revokedAt,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'uuid'),
            Fields::string($payload, 'accessKeyHint'),
            Fields::string($payload, 'state'),
            Fields::string($payload, 'createdAt'),
            Fields::optionalString($payload, 'activatedAt'),
            Fields::optionalString($payload, 'revokedAt'),
        );
    }
}
