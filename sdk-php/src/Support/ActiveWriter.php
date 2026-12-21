<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** Another staff member actively drafting a reply or note on the same ticket. */
final readonly class ActiveWriter
{
    public function __construct(
        public string $staffUserUuid,
        public string $kindSlug,
        public string $updatedAt,
        public ?string $authorName = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'staffUserUuid'),
            Fields::string($payload, 'kindSlug'),
            Fields::string($payload, 'updatedAt'),
            Fields::optionalString($payload, 'authorName'),
        );
    }
}
