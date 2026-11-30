<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** The originals the archive holds. Attachments still to fetch are the connector's pendingMedia. */
final readonly class AppMessageAttachmentCoverage
{
    public function __construct(
        public int $stored,
        public int $uploading,
        public AppMessageAttachmentExtraction $extraction,
        public AppMessageThumbnailCoverage $thumbnails,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'stored'),
            Fields::integer($payload, 'uploading'),
            AppMessageAttachmentExtraction::fromPayload(Fields::object($payload, 'extraction')),
            AppMessageThumbnailCoverage::fromPayload(Fields::object($payload, 'thumbnails')),
        );
    }
}
