<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\Site;

use HaakCo\Custd\Fields;

final readonly class AppErrorMessageCaptureResponse
{
    public function __construct(
        public int $updatedCount,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'updatedCount'),
        );
    }
}
