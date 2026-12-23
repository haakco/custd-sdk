<?php

declare(strict_types=1);

namespace HaakCo\Custd\Support;

use HaakCo\Custd\Fields;

/** One public link attached to a help ticket. */
final readonly class HelpTicketLink
{
    public function __construct(
        public string $kind,
        public string $id,
        public string $url,
        public ?string $label = null,
        public ?string $linkUuid = null,
        public ?string $createdAt = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'kind'),
            Fields::string($payload, 'id'),
            Fields::string($payload, 'url'),
            Fields::optionalString($payload, 'label'),
            Fields::optionalString($payload, 'linkUuid'),
            Fields::optionalString($payload, 'createdAt'),
        );
    }
}
