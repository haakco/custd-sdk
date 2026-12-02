<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppWriteResult counts what one write recorded and what Custd already had.
 */
final readonly class AppWriteResult
{
    public function __construct(
        public int $recorded,
        public int $duplicates,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'recorded'),
            Fields::integer($payload, 'duplicates'),
        );
    }
}
