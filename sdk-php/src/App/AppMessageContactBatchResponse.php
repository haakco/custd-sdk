<?php

declare(strict_types=1);

namespace HaakCo\Custd\App;

use HaakCo\Custd\Fields;

final readonly class AppMessageContactBatchResponse
{
    public function __construct(
        public int $recordedNames,
        public int $linkedPeople,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(Fields::integer($payload, 'recordedNames'), Fields::integer($payload, 'linkedPeople'));
    }
}
