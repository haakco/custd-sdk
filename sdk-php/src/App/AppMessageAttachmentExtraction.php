<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** OCR and PDF text outcomes of stored originals. */
final readonly class AppMessageAttachmentExtraction
{
    public function __construct(
        public int $pending,
        public int $ready,
        public int $partial,
        public int $failed,
        public int $skipped,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'pending'),
            Fields::integer($payload, 'ready'),
            Fields::integer($payload, 'partial'),
            Fields::integer($payload, 'failed'),
            Fields::integer($payload, 'skipped'),
        );
    }
}
