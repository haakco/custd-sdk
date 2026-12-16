<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

final readonly class AppProcessingStatus
{
    public function __construct(
        public string $status,
        public string $appSlug,
        public int $workerCount,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'status'),
            Fields::string($payload, 'appSlug'),
            Fields::integer($payload, 'workerCount'),
        );
    }
}
