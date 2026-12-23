<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin\App;

use HaakCo\Custd\Fields;

/** What removing an app's hosting deleted and kept. siteRemoved and releasesPurged count this request's work. */
final readonly class HostedAppRemoval
{
    public function __construct(
        public string $environmentId,
        public bool $siteRemoved,
        public int $releasesPurged,
        public bool $filesKept,
        public bool $environmentKept,
        public bool $credentialsKept,
    ) {
    }

    public static function fromPayload(\stdClass $payload): self
    {
        return new self(
            Fields::string($payload, 'environmentId'),
            Fields::boolean($payload, 'siteRemoved'),
            Fields::integer($payload, 'releasesPurged'),
            Fields::boolean($payload, 'filesKept'),
            Fields::boolean($payload, 'environmentKept'),
            Fields::boolean($payload, 'credentialsKept'),
        );
    }
}
