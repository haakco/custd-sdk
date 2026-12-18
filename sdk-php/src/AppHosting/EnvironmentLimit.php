<?php

declare(strict_types=1);

namespace HaakCo\Custd\AppHosting;

use HaakCo\Custd\Fields;

/**
 * How many server-side app environments the company may hold and holds. Only a platform operator sees hostingPool,
 * or hostingPoolDetail when it could not be read.
 */
final readonly class EnvironmentLimit
{
    /** @param list<PackageBudget> $packages */
    public function __construct(
        public int $limit,
        public int $used,
        public ?Pool $hostingPool = null,
        public ?string $hostingPoolDetail = null,
        public ?ExtraStoragePolicy $extraStorage = null,
        public array $packages = [],
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $pool = Fields::optionalObject($payload, 'hostingPool');
        $extraStorage = Fields::optionalObject($payload, 'extraStorage');

        return new self(
            Fields::integer($payload, 'limit'),
            Fields::integer($payload, 'used'),
            $pool === null ? null : Pool::fromPayload($pool),
            Fields::optionalString($payload, 'hostingPoolDetail'),
            $extraStorage === null ? null : ExtraStoragePolicy::fromPayload($extraStorage),
            array_map(PackageBudget::fromPayload(...), Fields::optionalObjects($payload, 'packages') ?? []),
        );
    }
}
