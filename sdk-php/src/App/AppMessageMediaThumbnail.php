<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** Thumbnail state of one attachment. When ready, downloadThumbnail reads it; the size reserves layout. */
final readonly class AppMessageMediaThumbnail
{
    public function __construct(
        public AppMessageThumbnailStatus $status,
        public ?string $contentType = null,
        public ?int $width = null,
        public ?int $height = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            AppMessageThumbnailStatus::from(Fields::string($payload, 'status')),
            Fields::optionalString($payload, 'contentType'),
            Fields::optionalInteger($payload, 'width'),
            Fields::optionalInteger($payload, 'height'),
        );
    }
}
