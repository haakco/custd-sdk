<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Extra NVMe storage step and cap policy for app server packages. */
final readonly class ExtraStoragePolicy
{
    public function __construct(
        public int $blockGb,
        public int $maxGib,
        public int $stepGib,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'blockGb'),
            Fields::integer($payload, 'maxGib'),
            Fields::integer($payload, 'stepGib'),
        );
    }
}
