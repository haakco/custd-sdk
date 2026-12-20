<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/** Resource budget for one hosted app server package size. */
final readonly class PackageBudget
{
    public function __construct(
        public string $size,
        public int $cpuMillicores,
        public int $memoryMib,
        public int $storageGib,
        public ?int $appFilesFloorGib = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'size'),
            Fields::integer($payload, 'cpuMillicores'),
            Fields::integer($payload, 'memoryMib'),
            Fields::integer($payload, 'storageGib'),
            Fields::optionalInteger($payload, 'appFilesFloorGib'),
        );
    }
}
