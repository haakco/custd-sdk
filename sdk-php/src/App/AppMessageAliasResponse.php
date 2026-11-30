<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageAliasResponse
{
    public function __construct(
        public int $mergedMessages,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::integer($payload, 'mergedMessages'));
    }
}
