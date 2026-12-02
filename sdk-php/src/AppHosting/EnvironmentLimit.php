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
    public function __construct(
        public int $limit,
        public int $used,
        public ?Pool $hostingPool = null,
        public ?string $hostingPoolDetail = null,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        $pool = Fields::optionalObject($payload, 'hostingPool');

        return new self(
            Fields::integer($payload, 'limit'),
            Fields::integer($payload, 'used'),
            $pool === null ? null : Pool::fromPayload($pool),
            Fields::optionalString($payload, 'hostingPoolDetail'),
        );
    }
}
