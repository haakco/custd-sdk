<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/**
 * AppRealtimeLimits reports the active publish, grant and subscription limits for an app environment.
 */
final readonly class AppRealtimeLimits
{
    public function __construct(
        public int $changesPerBatch,
        public int $publishRatePerApp,
        public int $publishBurstPerApp,
        public int $publishRatePerTenant,
        public int $grantRatePerApp,
        public int $channelsPerGrant,
        public int $minGrantTtlSeconds,
        public int $maxGrantTtlSeconds,
        public int $maxChannelSubscriptions,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::integer($payload, 'changesPerBatch'),
            Fields::integer($payload, 'publishRatePerApp'),
            Fields::integer($payload, 'publishBurstPerApp'),
            Fields::integer($payload, 'publishRatePerTenant'),
            Fields::integer($payload, 'grantRatePerApp'),
            Fields::integer($payload, 'channelsPerGrant'),
            Fields::integer($payload, 'minGrantTtlSeconds'),
            Fields::integer($payload, 'maxGrantTtlSeconds'),
            Fields::integer($payload, 'maxChannelSubscriptions'),
        );
    }
}
