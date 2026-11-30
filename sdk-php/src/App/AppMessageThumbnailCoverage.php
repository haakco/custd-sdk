<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

/** Current-recipe thumbnail outcomes of stored images. */
final readonly class AppMessageThumbnailCoverage
{
    public function __construct(
        public int $notRequested,
        public int $pending,
        public int $ready,
        public int $failed,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'notRequested'),
            Fields::integer($payload, 'pending'),
            Fields::integer($payload, 'ready'),
            Fields::integer($payload, 'failed'),
        );
    }
}
