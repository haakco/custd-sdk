<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** One attachment page that matched an archive search. */
final readonly class AppMessageAttachmentPageMatch
{
    public function __construct(
        public string $mediaUuid,
        public int $pageNumber,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'mediaUuid'),
            Fields::integer($payload, 'pageNumber'),
        );
    }
}
